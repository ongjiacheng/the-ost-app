import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Link as RouterLink, useNavigate, useRevalidator, useSearchParams } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import { useColorScheme, useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";

import SubwayIcon from "@mui/icons-material/Subway";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import stations from "../assets/stations.json";
import { buildRailTracks } from "./api.update";

import { crowdMap, holidays, lineMap, lines, storageUrl } from "../constants";

import type { FeatureCollection, Position } from "geojson";
import type { TrainCrowdType, TrainScheduleType, TrainStationType } from "../types";
import type { Route } from "./+types/mrt";

maplibre.setWorkerUrl(workerUrl);

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export async function loader({ request }: Route.LoaderArgs) {
    const { searchParams } = new URL(request.url);
    const line = searchParams.get("line");
    if (line && (!Object.hasOwn(lines, line) || line.endsWith("LRT")))
        throw new Response("Line not found", { status: 404 });
    const now = Date.now() / 1000;
    const slugs: Record<string, TrainStationType[]> = {};
    for (const group of stations) {
        for (const station of group.stations) {
            const slug = station.english.toLowerCase().replaceAll(" ", "-");
            (slugs[slug] ??= []).push(station);
        }
    }
    const tracks: Record<string, Position[]> = {};
    const network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const trips = (await Promise.all((line ? [line] : Object.keys(lines)).map(async line => {
        const [map, schedule] = await Promise.all(
            [`/map/${line}.geojson`, `/train/${line}.json`]
                .map(async path => {
                    try {
                        const response = await fetch(`${storageUrl}${path}`);
                        return response.ok ? await response.json() : null;
                    } catch {
                        return null;
                    }
                })
        ) as [FeatureCollection & { tracks?: typeof tracks; directionalTracks?: boolean } | null, TrainScheduleType | null];
        const group = stations.find(g => g.stations.some(s => s.code.startsWith(lines[line])))?.stations;
        if (map) Object.assign(tracks, map.directionalTracks ? map.tracks : buildRailTracks(map.features, group ?? []));
        for (const { properties, geometry } of map?.features ?? []) {
            if (geometry.type === "LineString") {
                network.features.push({ type: "Feature", geometry, properties: { line, lineCode: lines[line] } });
                continue;
            }
            const name: string = properties?.["name:en"] ?? properties?.name ?? "";
            const slug = geometry.type === "Point"
                ? name.replace(/ (?:\([A-Z]+\d+\)|- .*Loop.*)$/, "").toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "")
                : undefined;
            const matches = slug ? slugs[slug] ?? [] : [];
            network.features.push({
                type: "Feature", geometry,
                properties: {
                    line, lineCode: lines[line], name, slug: matches.length ? slug : undefined,
                    stationCodes: matches.map(s => s.code).join(" "), stationName: matches[0]?.english,
                    code: matches.find(s => group?.includes(s))?.code.split(" ")[0]
                }
            });
        }
        if (!schedule) return [];
        return [-1, 0, 1].flatMap(offset => {
            const start = Math.floor((now + 28800) / 86400 + offset) * 86400 - 28800;
            const date = new Date((start + 28800) * 1000);
            const isoDate = date.toISOString().slice(0, 10);
            const day = isoDate.replaceAll("-", "");
            const serviceDay = holidays.includes(isoDate) ? 0 : date.getUTCDay();
            const active = new Set<string>();
            for (const [id, service] of Object.entries(schedule.calendar)) {
                if (service.exceptions[day] ?? (day >= service.start && day <= service.end && service.days[serviceDay]))
                    active.add(id);
            }
            return schedule.trips
                .filter(t => active.has(t.service) && start + t.stops.at(-1)![1] >= now && start + t.stops[0][1] <= now + 3600)
                .map(({ id, destination, stops }) => ({
                    id, start, stops, lineCode: lines[line],
                    name: destination === "Anticlockwise" ? `↺ ${destination}`
                        : destination === "Clockwise" ? `↻ ${destination}`
                        : group?.some(s => s.english === destination && s.code.split(" ").includes(stops.at(-1)![0]))
                            ? `${stops.at(-1)![0]} ${destination}` : destination,
                    run: Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2))
                }));
        });
    }))).flat();
    let neighbours: Record<string, string[]> | undefined;
    for (const { stops } of trips)
        for (let i = 1; i < stops.length; i++) {
            const [from, to] = [stops[i - 1][0], stops[i][0]];
            if (tracks[`${from}-${to}`]) continue;
            if (!neighbours) {
                neighbours = {};
                for (const key of Object.keys(tracks)) {
                    const [a, b] = key.split("-");
                    (neighbours[a] ??= []).push(b);
                }
            }
            const paths = new Map<string, Position[]>([[from, []]]);
            for (const [code, path] of paths) {
                if (paths.has(to)) break;
                for (const end of neighbours[code] ?? [])
                    if (!paths.has(end))
                        paths.set(end, path.concat(tracks[`${code}-${end}`].map(([x, y, d]) => [x, y, d + (path.at(-1)?.[2] ?? 0)])));
            }
            if (paths.get(to)?.length) tracks[`${from}-${to}`] = paths.get(to)!;
        }
    return { network, line, tracks, trips };
}

export default function MRT({ loaderData }: Route.ComponentProps) {
    const { line } = loaderData;
    const [, setSearchParams] = useSearchParams();
    const { palette } = useTheme();
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">MRT</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" }, py: 2 }}>
                <Stack direction="row" sx={{ alignItems: "center", justifyContent: { xs: "center", sm: "space-between" }, flexWrap: "wrap", gap: 1 }}>
                    <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                        MRT<SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    </Typography>
                    <ToggleButtonGroup aria-label="Line" value={line || "all"} size="small" exclusive
                        sx={{ border: 1, borderColor: "divider", borderRadius: 6, p: 0.5, flexWrap: "wrap", justifyContent: "center" }}
                        onChange={(_, value) => {
                            if (value) setSearchParams(params => {
                                params.delete("day");
                                if (value === "all") params.delete("line");
                                else params.set("line", value);
                                return params;
                            }, { preventScrollReset: true });
                        }}>
                        {["all", ...Object.keys(lines).filter(code => !code.endsWith("LRT"))].map(code => (
                            <ToggleButton key={code} value={code} style={{
                                border: 0, borderRadius: 20,
                                backgroundColor: code === (line || "all") ? palette.primary.main : undefined
                            }}>{code === "all" ? "All" : code}</ToggleButton>
                        ))}
                    </ToggleButtonGroup>
                </Stack>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore MRT stations by line.</Typography>
            </Box>
            <RailMap key={line} {...loaderData} />
            {stations.filter(group => group.line.endsWith(" MRT Line") &&
                (!line || group.stations.some(station => station.code.startsWith(lines[line])))).map(group => (
                <Box component="section" key={group.line} sx={{ mt: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{group.line}</Typography>
                    <RailTable table={group.stations} />
                </Box>
            ))}
        </Container>
    )
}

function RailMap({ network, line, trips, tracks }: Route.ComponentProps["loaderData"]) {
    const [mapInstance, setMapInstance] = useState<maplibre.Map | null>(null);
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});

    useEffect(() => {
        const controller = new AbortController();
        const query = new URLSearchParams((line ? [line] : Object.keys(lines)).map(code => ["TrainLine", code]));
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            try {
                const response = await fetch(`/api/train-crowd?${query}`, { signal: controller.signal });
                const data = response.ok ? await response.json() : {};
                if (!controller.signal.aborted) setCrowd(data);
            } catch {
                if (!controller.signal.aborted) setCrowd({});
            }
            if (!controller.signal.aborted) timer = setTimeout(refresh, 600_000 - Date.now() % 600_000);
        }
        refresh();
        return () => {
            controller.abort();
            clearTimeout(timer);
        };
    }, [line]);
    const container = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const { revalidate } = useRevalidator();

    useEffect(() => {
        const timer = setInterval(revalidate, 55 * 60_000);
        return () => clearInterval(timer);
    }, [revalidate]);

    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;
    const fitLine = useEffectEvent((map: maplibre.Map) => {
        if (!line) return;
        const bounds = new maplibre.LngLatBounds();
        for (const { geometry } of network.features)
            if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
        if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 32, duration: 0 });
    });

    useEffect(() => {
        if (!colorMode) return;
        const lineColor: maplibre.ExpressionSpecification = [
            "to-color", ["get", ["get", "lineCode"], ["literal", Object.fromEntries(Object.entries(lineMap).map(([code, color]) => [code, color[colorMode]]))]]
        ];
        const map = new maplibre.Map({
            container: container.current!,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`,
            bounds: [[103.600, 1.235], [104.045, 1.475]],
            fitBoundsOptions: { padding: 20 },
            attributionControl: false
        });
        fitLine(map);
        map.addControl(new maplibre.AttributionControl({ compact: true }));
        map.addControl(new maplibre.ScaleControl(), "top-right");
        map.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        map.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        map.addControl(new maplibre.FullscreenControl({ container: container.current! }), "top-right");
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div");
        const identifier = document.createElement("strong");
        const detail = document.createElement("em");
        detail.style.display = "block";
        let pointer: maplibre.MapMouseEvent | undefined;
        let timer: ReturnType<typeof setInterval>;
        content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";
        map.once("load", () => {
            for (const id of ["network", "trains"]) {
                map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] }, generateId: id === "network" });
            }
            map.addLayer({
                id: "network-lines", type: "line", source: "network", filter: ["==", ["geometry-type"], "LineString"],
                layout: { "line-cap": "round", "line-join": "round" },
                paint: { "line-color": lineColor, "line-width": 4 }
            });
            map.addLayer({
                id: "stations", type: "circle", source: "network",
                filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 0, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 0, 4]
                    ],
                    "circle-stroke-color": [
                        "match", ["feature-state", "crowd"],
                        "l", palette.success[colorMode],
                        "m", palette.warning[colorMode],
                        "h", palette.error[colorMode],
                        palette.grey[colorMode === "dark" ? 700 : 400]
                    ],
                    "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], lineColor],
                    "circle-radius": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8]
                    ]
                }
            });
            const context = new OffscreenCanvas(56, 56).getContext("2d")!;
            context.setTransform(2, 0, 0, 2, 28, 28);
            context.strokeStyle = "#FFF";
            context.moveTo(0, -10);
            context.lineTo(15 * Math.tan(20 * Math.PI / 180), 5);
            context.lineTo(-15 * Math.tan(20 * Math.PI / 180), 5);
            context.closePath();
            for (const code of Object.values(lines)) {
                context.clearRect(-14, -14, 28, 28);
                context.fillStyle = lineMap[code][colorMode];
                context.fill();
                context.stroke();
                map.addImage(`train-${code}`, context.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
            }
            map.addLayer({
                id: "trains", type: "symbol", source: "trains",
                layout: {
                    "icon-image": "train-{lineCode}",
                    "icon-rotate": ["get", "bearing"],
                    "icon-rotation-alignment": "map",
                    "icon-pitch-alignment": "viewport",
                    "icon-allow-overlap": true,
                    "icon-ignore-placement": true
                }
            });
            let hoveredStation: string | number | undefined;
            function hover(event: maplibre.MapMouseEvent) {
                const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, {
                    layers: ["trains", "stations"]
                })[0];
                const station = feature?.layer.id === "stations" ? feature.id : undefined;
                if (station !== hoveredStation) {
                    if (hoveredStation !== undefined) map.removeFeatureState({ source: "network", id: hoveredStation }, "hover");
                    if (station !== undefined) map.setFeatureState({ source: "network", id: station }, { hover: true });
                    hoveredStation = station;
                }
                map.getCanvas().style.cursor = station !== undefined ? "pointer" : "";
                if (!feature) {
                    popup.remove();
                    return;
                }
                const { run, name, stationCodes, departure, arrival } = feature.properties;
                if (feature.layer.id === "trains") {
                    const now = Date.now() / 1000;
                    const seconds = Math.max(0, Math.ceil((now < departure ? departure : arrival) - now));
                    detail.textContent = `${now < departure ? "Departs" : "Arrives"} ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
                    identifier.textContent = String(run);
                    content.replaceChildren(identifier, ` to ${name}`, detail);
                } else if (station !== undefined) {
                    const level: TrainCrowdType["CrowdLevel"] = map.getFeatureState({ source: "network", id: station }).crowd ?? "NA";
                    identifier.textContent = stationCodes;
                    detail.textContent = level === "NA" ? "Crowd Unavailable" : `${crowdMap[level].label} Crowd`;
                    content.replaceChildren(identifier, ` ${name}`, detail);
                }
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
            }
            map.on("mousemove", event => hover(pointer = event));
            map.on("mouseout", event => {
                pointer = undefined;
                hover(event);
            });
            timer = setInterval(() => {
                if (pointer && popup.isOpen()) hover(pointer);
            }, 1000);
            map.on("click", "stations", event => {
                const slug = event.features?.[0]?.properties?.slug;
                if (slug) navigate(`/station/${slug}`);
            });
            setMapInstance(map);
        });
        return () => {
            clearInterval(timer);
            popup.remove();
            map.remove();
        };
    }, [colorMode, palette, navigate]);

    useEffect(() => {
        if (!mapInstance?.getStyle()?.sources?.network) return;
        mapInstance.removeFeatureState({ source: "network" });
        mapInstance.getSource<maplibre.GeoJSONSource>("network")?.setData(network);
    }, [mapInstance, network]);

    useEffect(() => {
        if (!mapInstance?.getStyle()?.sources?.network) return;
        for (const [id, { properties, geometry }] of network.features.entries()) {
            if (geometry.type !== "Point" || !properties) continue;
            mapInstance.setFeatureState({ source: "network", id }, {
                crowd: crowd[properties.code]?.CrowdLevel ?? "NA"
            });
        }
    }, [mapInstance, network, crowd]);

    useEffect(() => {
        if (!mapInstance?.getStyle()?.sources?.trains) return;
        const source = mapInstance.getSource<maplibre.GeoJSONSource>("trains")!;
        function update() {
            const now = Date.now() / 1000;
            const features: FeatureCollection["features"] = [];
            for (const { id, start, run, name, lineCode, stops } of trips) {
                const time = now - start;
                if (time < stops[0][1] || time >= stops.at(-1)![1]) continue;
                const i = stops.findIndex(stop => stop[1] > time);
                const [[from, , departure], [to, arrival]] = [stops[i - 1], stops[i]];
                const track = tracks[`${from}-${to}`];
                if (!track?.length) continue;
                const duration = arrival - departure;
                const elapsed = Math.max(0, time - departure);
                const total = track.at(-1)![2];
                const ramp = duration / 2 - Math.sqrt(Math.max(0, duration ** 2 / 4 - total * 111200));
                const distance = elapsed === 0 ? 0 : total / (duration - ramp) * (
                    elapsed < ramp ? elapsed ** 2 / (2 * ramp) :
                    elapsed > duration - ramp ? duration - ramp - (duration - elapsed) ** 2 / (2 * ramp) :
                    elapsed - ramp / 2
                );
                const end = track.findIndex(point => point[2] > distance);
                if (end < 1) continue;
                const [[x, y, d], [u, v, length]] = [track[end - 1], track[end]];
                const t = (distance - d) / (length - d);
                features.push({
                    type: "Feature", id,
                    properties: {
                        run, name, lineCode, departure: start + departure, arrival: start + arrival,
                        bearing: Math.atan2((u - x) * Math.cos(y * Math.PI / 180), v - y) * 180 / Math.PI
                    },
                    geometry: { type: "Point", coordinates: [x + t * (u - x), y + t * (v - y)] }
                });
            }
            source.setData({ type: "FeatureCollection", features });
        }
        update();
        const timer = setInterval(update, 100);
        return () => clearInterval(timer);
    }, [mapInstance, trips, tracks]);

    return (
        <Paper ref={container} role="region" aria-label="MRT and LRT network map"
            sx={{ minWidth: 0, width: "100%", aspectRatio: "16 / 9", minHeight: 320 }} />
    );
}

function RailTable(props: { table: TrainStationType[] }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table aria-label="MRT stations" sx={{ borderColor: "divider", tableLayout: "fixed", minWidth: 650 }}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={{ width: "15%" }}>Code</TableCell>
                        <TableCell sx={{ width: "35%" }}>English (Malay) Name</TableCell>
                        <TableCell sx={{ width: "20%" }}>Chinese</TableCell>
                        <TableCell sx={{ width: "30%" }}>Tamil</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {props.table.map(station => (
                        <TableRow key={station.code}>
                            <TableCell>
                                <Typography variant="body2" sx={{ color: `light-dark(${lineMap[station.code.slice(0, 2)]?.light ?? "#999999"}, ${lineMap[station.code.slice(0, 2)]?.dark ?? "#999999"})` }}>
                                    {station.code}
                                </Typography>
                            </TableCell>
                            <TableCell>
                                <Link component={RouterLink} to={`/station/${encodeURIComponent(station.english.toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, ""))}`} underline="hover">
                                    {station.english} {station.malay && `\n(${station.malay})`}
                                </Link>
                            </TableCell>
                            <TableCell>{station.chinese}</TableCell>
                            <TableCell>{station.tamil}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Paper>
    );
}
