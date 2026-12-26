import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useRef, useState } from "react";
import { Link as RouterLink, useNavigate } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import { useColorScheme, useTheme } from "@mui/material/styles";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import stationGroups from "../assets/stations.json";
import { crowdMap, holidays, lineMap, lines, stationLines, storageUrl } from "../constants";
import { buildRailTracks } from "./api.update";
import type { FeatureCollection, Position } from "geojson";
import type { StationIndex, TrainCrowdType, TrainScheduleType, TrainTimingType } from "../types";
import type { Route } from "./+types/station_.$station";

maplibre.setWorkerUrl(workerUrl);

export async function loader({ params }: Route.LoaderArgs) {
    const now = Date.now();
    const names = new Map<string, typeof stationGroups[number]["stations"]>();
    for (const group of stationGroups) for (const row of group.stations) {
        const slug = row.english.toLowerCase().replaceAll(" ", "-");
        names.set(slug, [...(names.get(slug) ?? []), row]);
    }
    const namesAtStation = names.get(params.station)?.[0];
    if (!namesAtStation) throw new Response("Station not found", { status: 404 });
    const response = await fetch(`${storageUrl}/station/${params.station}.json`);
    if (!response.ok) throw new Response("Failed to fetch station", { status: response.status });
    const { chinese, malay, tamil } = namesAtStation;
    const { exits = [], stops, stations, ...station }: StationIndex = await response.json();
    const network: FeatureCollection = {
        type: "FeatureCollection",
        features: exits.map(({ code, coordinates }) => ({ type: "Feature", geometry: { type: "Point", coordinates }, properties: { exit: code } }))
    };
    const midnight = Math.floor((now / 1000 + 28800) / 86400) * 86400 - 28800;
    const timings = new Map<string, TrainTimingType & { to?: string }>();
    const tracks: Record<string, Position[]> = {};
    const patterns = new Map<string, { lineCode: string; name: string; stops: [string, number, number][]; runs: [number, number][] }>();
    await Promise.all(station.lines.map(async line => {
        const lineCode = lines[line];
        const [map, schedule] = await Promise.all([
            fetch(`${storageUrl}/map/${line}.geojson`).then(response => response.ok ? response.json() : null).catch(() => null),
            fetch(`${storageUrl}/train/${line}.json`).then(response => response.ok ? response.json() : null).catch(() => null)
        ]) as [(FeatureCollection & { tracks?: typeof tracks; directionalTracks?: boolean }) | null, TrainScheduleType | null];
        const group = stationGroups.find(group => group.stations.some(s => s.code.startsWith(lineCode)));
        if (map && schedule) {
            Object.assign(tracks, map.directionalTracks && map.tracks ? map.tracks : buildRailTracks(map.features, group?.stations ?? []));
        }
        for (const { properties, geometry } of map?.features ?? []) {
            const label = properties?.["name:en"] ?? properties?.name ?? "";
            const slug = geometry.type === "Point" && label.replace(/ (?:\([A-Z]+\d+\)|- .*Loop.*)$/, "")
                .toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "");
            if (slug === params.station) continue;
            const matches = slug ? names.get(slug) : undefined;
            network.features.push({
                type: "Feature", geometry, properties: {
                    lineCode, slug: matches ? slug : undefined, name: matches?.[0].english ?? label,
                    stationCodes: matches?.map(row => row.code).join(" ")
                }
            });
        }
        if (!schedule) return;
        for (const start of [midnight - 86400, midnight, midnight + 86400]) {
            const date = new Date((start + 28800) * 1000);
            const isoDate = date.toISOString().slice(0, 10);
            const day = isoDate.replaceAll("-", "");
            const serviceDay = holidays.includes(isoDate) ? 0 : date.getUTCDay();
            const active = new Set(Object.entries(schedule.calendar).filter(([, calendar]) =>
                calendar.exceptions[day] ?? (day >= calendar.start && day <= calendar.end && calendar.days[serviceDay])
            ).map(([id]) => id));
            for (const [id, service, index, base] of schedule.runs) {
                if (!active.has(service)) continue;
                const [destination, stops] = schedule.patterns[index];
                for (let i = 0; i < stops.length - 1; i++) {
                    const [code, arrival, departure, platform = ""] = stops[i];
                    if (!station.codes.includes(code)) continue;
                    const key = JSON.stringify([start, code, platform, destination]);
                    const value = (start + base + departure) * 1000;
                    let row = timings.get(key);
                    if (!row) {
                        const to = group?.stations.find(s => s.english === destination.split(" Service ")[0])?.code.split(" ").find(id => id.startsWith(code.slice(0, 2)));
                        row = { code, day: start * 1000, platform, destination, to, first: value, last: value, trains: [] };
                        timings.set(key, row);
                    }
                    row.first = Math.min(row.first, value);
                    row.last = Math.max(row.last, value);
                    if (value > now) row.trains.push({ arrival: (start + base + arrival) * 1000, departure: value });
                }
                const [end, arrival] = stops.at(-1)!;
                if (start + base + arrival < now / 1000) continue;
                const key = `${line}:${index}`;
                if (!patterns.has(key)) {
                    const offsets: [string, number, number][] = [];
                    for (const [code, arrival, departure] of stops) offsets.push([code, arrival, departure]);
                    let name = destination;
                    if (destination === "Anticlockwise") name = "↺ Anticlockwise";
                    else if (destination === "Clockwise") name = "↻ Clockwise";
                    else for (const station of group?.stations ?? []) {
                        if (station.english === destination && station.code.split(" ").includes(end)) {
                            name = `${end} ${destination}`;
                            break;
                        }
                    }
                    patterns.set(key, { lineCode, name, stops: offsets, runs: [] });
                }
                const run = Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2));
                patterns.get(key)!.runs.push([start + base, run]);
            }
        }
    }));
    const trips = [...patterns.values()];
    const neighbours: Record<string, string[]> = {};
    for (const key of Object.keys(tracks)) {
        const [from, to] = key.split("-");
        (neighbours[from] ??= []).push(to);
    }
    for (const { stops } of trips) {
        for (let i = 1; i < stops.length; i++) {
            const from = stops[i - 1][0], to = stops[i][0];
            if (tracks[`${from}-${to}`]) continue;
            const paths = new Map<string, Position[]>([[from, []]]);
            for (const [code, path] of paths) {
                if (paths.has(to)) break;
                for (const end of neighbours[code] ?? [])
                    if (!paths.has(end))
                        paths.set(end, path.concat(tracks[`${code}-${end}`].map(([x, y, d]) => [x, y, d + (path.at(-1)?.[2] ?? 0)])));
            }
            if (paths.get(to)?.length) tracks[`${from}-${to}`] = paths.get(to)!;
        }
    }
    for (const row of timings.values()) row.trains.sort((a, b) => a.departure - b.departure);
    for (const stop of stops) {
        network.features.push({
            type: "Feature", geometry: { type: "Point", coordinates: stop.coordinates }, properties: { stop: stop.code, name: stop.name }
        });
    }
    const grouped = new Map<string[], string[][]>();
    for (const row of [...stops, ...stations]) {
        const groups = new Map<string, string[]>();
        for (const service of new Set(row.services)) {
            const number = service.match(/^\d+/)?.[0] ?? service;
            if (!groups.has(number)) groups.set(number, []);
            groups.get(number)!.push(service);
        }
        grouped.set(row.services, [...groups.values()].map(group => group.sort()));
    }
    return {
        station: { ...station, chinese, malay, tamil, timings: [...timings.values()] }, network, now, tracks, trips,
        stops: stops.map(stop => ({ ...stop, services: grouped.get(stop.services)! })),
        stations: stations.map(row => ({ ...row, services: grouped.get(row.services)! }))
    };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Station Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.station.codes.join(" ")} ${loaderData.station.name} | One Stop Transport` }];
}

type LoaderData = Route.ComponentProps["loaderData"];

const panelSize = { width: "100%", aspectRatio: "16 / 9", minHeight: 320 };

function StationMap({ station, network, tracks, trips }: Pick<LoaderData, "station" | "network" | "tracks" | "trips">) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>();
    const container = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;

    useEffect(() => {
        if (!colorMode || !container.current || !station.coordinates) return;
        const center = station.coordinates as [number, number];
        const code = station.codes.join(" ");
        const map = new maplibre.Map({
            container: container.current,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`, center, zoom: 15, attributionControl: false
        });
        const colors = Object.fromEntries(Object.entries(lineMap).map(([code, value]) => [code, value[colorMode]]));
        const pin = new maplibre.Marker({ color: colors[code.slice(0, 2)] ?? palette.primary.main }).setLngLat(center).addTo(map);
        const pinElement = pin.getElement();
        pinElement.setAttribute("aria-label", `Current station ${code} ${station.name}`);

        map.addControl(new maplibre.AttributionControl({ compact: true }));
        map.addControl(new maplibre.ScaleControl(), "top-right");
        map.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        map.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        map.addControl(new maplibre.FullscreenControl({ container: container.current }), "top-right");

        const content = document.createElement("div");
        const identifier = document.createElement("strong");
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false }).setDOMContent(content);
        const detail = document.createElement("em");
        detail.style.display = "block";
        let pointer: maplibre.MapMouseEvent | undefined;
        let timer: ReturnType<typeof setInterval>;
        pinElement.onmouseenter = () => {
            content.style.cssText = "color:#222";
            identifier.textContent = code;
            content.replaceChildren(identifier, ` ${station.name}`);
            popup.setOffset(42).setLngLat(pin.getLngLat()).addTo(map);
        };
        pinElement.onmouseleave = () => popup.remove();

        map.once("load", () => {
            const color: maplibre.ExpressionSpecification = ["to-color", ["get", ["get", "lineCode"], ["literal", colors]], palette.primary.main];
            map.addSource("network", { type: "geojson", data: network, generateId: true });
            map.addLayer({
                id: "routes", type: "line", source: "network", filter: ["==", ["geometry-type"], "LineString"],
                paint: { "line-color": color, "line-width": 4, "line-opacity": 0.82 }
            });
            map.addLayer({
                id: "stations", type: "circle", source: "network", filter: ["all", ["==", ["geometry-type"], "Point"], ["has", "lineCode"]],
                paint: {
                    "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], color],
                    "circle-radius": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8]
                    ]
                }
            });
            const context = new OffscreenCanvas(80, 56).getContext("2d")!;
            for (const [key, width, height, fill] of [["exit", 36, 36, "#F8D45E"], ["stop", 80, 40, "#A1D242"]] as const) {
                context.clearRect(0, 0, width, height);
                context.beginPath();
                context.fillStyle = fill;
                context.roundRect(0, 0, width, height, 8);
                context.fill();
                map.addImage(key, context.getImageData(0, 0, width, height), { pixelRatio: 2 });
                map.addLayer({
                    id: `${key}s`, type: "symbol", source: "network", filter: ["has", key],
                    layout: {
                        "icon-image": key, "text-field": ["get", key], "text-size": 10
                    },
                    paint: { "text-color": "#222" }
                });
            }

            map.addSource("trains", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
            context.beginPath();
            context.setTransform(2, 0, 0, 2, 28, 28);
            context.strokeStyle = "#FFF";
            const halfBase = 15 * Math.tan(20 * Math.PI / 180);
            context.moveTo(0, -10);
            context.lineTo(halfBase, 5);
            context.lineTo(-halfBase, 5);
            context.closePath();
            for (const code of Object.values(lines)) {
                context.clearRect(-14, -14, 28, 28);
                context.fillStyle = colors[code];
                context.fill();
                context.stroke();
                map.addImage(`train-${code}`, context.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
            }
            map.addLayer({
                id: "trains", type: "symbol", source: "trains", layout: {
                    "icon-image": "train-{lineCode}", "icon-rotate": ["get", "bearing"],
                    "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport", "icon-allow-overlap": true, "icon-ignore-placement": true
                }
            });
            setSource(map.getSource<maplibre.GeoJSONSource>("trains")!);
            let hoveredStation: string | number | undefined;
            const hover = (event: maplibre.MapMouseEvent) => {
                const onPin = pinElement.matches(":hover");
                const feature = event.type === "mouseout" || onPin ? undefined : map.queryRenderedFeatures(event.point, {
                    layers: ["trains", "stops", "stations"]
                })[0];
                const id = feature?.layer.id === "stations" ? feature.id : undefined;
                if (id !== hoveredStation) {
                    if (hoveredStation !== undefined) map.removeFeatureState({ source: "network", id: hoveredStation }, "hover");
                    if (id !== undefined) map.setFeatureState({ source: "network", id }, { hover: true });
                    hoveredStation = id;
                }
                if (onPin) return;
                const data = feature?.properties;
                map.getCanvas().style.cursor = data?.stop || data?.slug ? "pointer" : "";
                if (feature?.layer.id === "trains") {
                    const { run, name, departure, arrival } = feature.properties;
                    const now = Date.now() / 1000;
                    const departing = now < departure;
                    const seconds = Math.max(0, Math.ceil((departing ? departure : arrival) - now));
                    content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";
                    identifier.textContent = String(run);
                    detail.textContent = `${departing ? "Departs" : "Arrives"} ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
                    content.replaceChildren(identifier, ` to ${name}`, detail);
                    popup.setOffset(8);
                } else if (data?.stop || data?.slug) {
                    content.style.cssText = "color:#222";
                    identifier.textContent = data.stop ?? data.stationCodes;
                    content.replaceChildren(identifier, ` ${data.name}`);
                    popup.setOffset(10);
                } else return popup.remove();
                popup.setLngLat(event.lngLat).addTo(map);
            };
            map.on("mousemove", event => hover(pointer = event));
            map.on("mouseout", event => {
                pointer = undefined;
                hover(event);
            });
            timer = setInterval(() => {
                if (pointer && popup.isOpen()) hover(pointer);
            }, 1000);
            map.on("click", ["stops", "stations"], event => {
                const data = event.features?.[0]?.properties;
                if (data?.stop) navigate(`/stop/${data.stop}`);
                else if (data?.slug) navigate(`/station/${data.slug}`);
            });
        });
        return () => {
            clearInterval(timer);
            setSource(undefined);
            popup.remove();
            pin.remove();
            map.remove();
        };
    }, [network, station, colorMode, navigate, palette]);

    useEffect(() => {
        if (!source || !trips.length) return;
        const runs = trips.flatMap(({ runs, stops, lineCode, name }) =>
            runs.map(([start, run]) => ({ start, run, name, stops, lineCode }))).sort((a, b) => a.start - b.start);
        const timer = setInterval(() => {
            const now = Date.now() / 1000;
            const features: FeatureCollection["features"] = [];
            for (const { start, run, name, lineCode, stops } of runs) {
                if (start > now) break;
                const time = now - start;
                if (time >= stops.at(-1)![1]) continue;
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
                        elapsed > duration - ramp ? duration - ramp - (duration - elapsed) ** 2 / (2 * ramp) : elapsed - ramp / 2
                );
                const end = track.findIndex(point => point[2] > distance);
                if (end < 1) continue;
                const [[x, y, d], [u, v, length]] = [track[end - 1], track[end]];
                const t = (distance - d) / (length - d);
                features.push({
                    type: "Feature", properties: {
                        run, name, lineCode, departure: start + departure, arrival: start + arrival,
                        bearing: Math.atan2((u - x) * Math.cos(y * Math.PI / 180), v - y) * 180 / Math.PI
                    }, geometry: { type: "Point", coordinates: [x + t * (u - x), y + t * (v - y)] }
                });
            }
            source.setData({ type: "FeatureCollection", features });
        }, 100);
        return () => clearInterval(timer);
    }, [source, trips, tracks]);

    return (
        <Paper ref={container} role="region" aria-label="Train station, estimated train positions and nearby bus stops" sx={panelSize}>
            {!station.coordinates && <Typography sx={{ p: 2 }}>Map Unavailable</Typography>}
        </Paper>
    );
}

const railStations = new Map(stationGroups.flatMap(group => group.stations.flatMap(({ english, code }) =>
    code.split(" ").map(code => [code, { name: english, previous: [] as string[], next: [] as string[] }] as const))));
for (const prefix of new Set([...railStations.keys()].map(code => code.slice(0, 2)))) {
    const path = [...railStations.keys()].filter(code => code.startsWith(prefix));
    if (prefix === "CC") path.push("CC4");
    if (prefix === "BP") path.push("BP6");
    if (["SE", "SW", "PE", "PW"].includes(prefix)) {
        path.unshift(prefix[0] + "TC");
        path.push(prefix[0] + "TC");
    }
    for (let i = 1; i < path.length; i++) {
        railStations.get(path[i - 1])!.next.push(path[i]);
        railStations.get(path[i])!.previous.push(path[i - 1]);
    }
}

function NextTrain({ station, now }: Pick<LoaderData, "station" | "now">) {
    const [time, setTime] = useState(now);
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});
    const midnight = Math.floor((time + 28_800_000) / 86_400_000) * 86_400_000 - 28_800_000;
    const { lines: stationLines, codes } = station;
    const refresh = Math.floor(time / 600_000);

    useEffect(() => {
        const timer = setInterval(() => setTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        if (!stationLines.length) return;
        const query = new URLSearchParams(stationLines.map(code => ["TrainLine", code]));
        for (const code of codes) query.append("Station", code);
        const controller = new AbortController();
        const { signal } = controller;
        fetch(`/api/train-crowd?${query}`, { signal })
            .then(response => {
                if (!response.ok) throw new Error(`Train crowd request failed: ${response.status}`);
                return response.json();
            })
            .then(data => { if (!signal.aborted) setCrowd(data); })
            .catch(() => { if (!signal.aborted) setCrowd({}); });
        return () => controller.abort();
    }, [stationLines, codes, refresh]);

    return (
        <Paper component="section" aria-label="Next train arrivals" tabIndex={0} sx={{ ...panelSize, px: 1, overflow: "auto" }}>
            {station.codes.map(code => {
                const timings = station.timings.filter(row => row.code === code);
                const day = timings.find(row => row.day < midnight && row.last > time)?.day ?? midnight;
                const daily = timings.filter(row => row.day === day).map(row => ({
                    ...row, times: row.trains.filter(train => train.departure > time && train.arrival <= time + 3_600_000).slice(0, 3)
                })).filter(row => row.times.length).sort((a, b) =>
                    a.platform.localeCompare(b.platform, "en", { numeric: true }) ||
                    Math.max(time, a.times[0].arrival) - Math.max(time, b.times[0].arrival) ||
                    a.times[0].departure - b.times[0].departure || a.destination.localeCompare(b.destination));
                const platformRows = new Map<string, number>();
                for (const { platform } of daily) platformRows.set(platform, (platformRows.get(platform) ?? 0) + 1);
                const { light, dark } = lineMap[code.slice(0, 2)];
                const level = crowd[code]?.CrowdLevel ?? "NA";
                return (
                    <Box key={code} sx={{ py: 1, textAlign: "center" }}>
                        <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
                            {(["previous", "next"] as const).map(side => (
                                <Stack key={side} sx={{ flex: 1, overflowWrap: "anywhere", order: side === "previous" ? -1 : 1, textAlign: side === "previous" ? "left" : "right" }}>
                                    {railStations.get(code)?.[side].map(id => (
                                        <Link key={id} component={RouterLink} to={`/station/${railStations.get(id)!.name.toLowerCase().replaceAll(" ", "-")}`} underline="hover">
                                            {side === "previous" && "← "}
                                            <Box component="span" sx={theme => ({ color: light, ...theme.applyStyles("dark", { color: dark }) })}>{id}</Box>
                                            {side === "next" && " →"}<br />
                                            {railStations.get(id)!.name}
                                        </Link>
                                    ))}
                                </Stack>
                            ))}
                            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ alignItems: "center" }}>
                                <Typography variant="h6" sx={theme => ({ color: light, ...theme.applyStyles("dark", { color: dark }) })}>{code}</Typography>
                                <Chip size="small"
                                    label={level === "NA" ? "Crowd Unavailable" : `${crowdMap[level].label} Crowd`}
                                    color={level === "l" ? "success" : level === "m" ? "warning" : level === "h" ? "error" : "default"} />
                            </Stack>
                        </Stack>
                        {!daily.length ? <Typography>Schedule Unavailable</Typography> : (
                            <Table size="small" aria-label={`Train timings for ${code}`} sx={{ "& .MuiTableCell-root": { textAlign: "center" } }}>
                                <TableHead>
                                    <TableRow>
                                        {["Platform", "To", "Next", "", "", "First / Last"].map(label => (
                                            <TableCell key={label}>{label}</TableCell>
                                        ))}
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {daily.map(({ platform, destination, to, times, first, last }, index) => (
                                        <TableRow key={`${platform}-${destination}`}>
                                            {daily[index - 1]?.platform !== platform && (
                                                <TableCell rowSpan={platformRows.get(platform)} sx={{ verticalAlign: "middle" }}>
                                                    {platform ? <Chip size="small" label={platform} /> : "—"}
                                                </TableCell>
                                            )}
                                            <TableCell component="th" scope="row">
                                                {to ? (
                                                    <Link component={RouterLink} to={`/station/${railStations.get(to)!.name.toLowerCase().replaceAll(" ", "-")}`} underline="hover">
                                                        <Box component="span" sx={theme => ({ color: light, ...theme.applyStyles("dark", { color: dark }) })}>{to}</Box>
                                                        {" "}{destination}
                                                    </Link>
                                                ) : destination}
                                            </TableCell>
                                            {[0, 1, 2].map(i => {
                                                const train = times[i];
                                                if (!train) return <TableCell key={i}>—</TableCell>;
                                                const status = train.arrival === train.departure || train.arrival <= time ? "Departs" : "Arrives";
                                                const seconds = Math.ceil(((status === "Departs" ? train.departure : train.arrival) - time) / 1000);
                                                return (
                                                    <TableCell key={i} sx={theme => ({
                                                        fontFamily: "monospace", whiteSpace: "nowrap", color: status === "Departs" ? "secondary.main" : "primary.main",
                                                        ...theme.applyStyles("dark", { color: status === "Departs" ? "secondary.light" : "primary.light" })
                                                    })}>
                                                        <Typography component="div" variant="caption">{status}</Typography>
                                                        {`${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`}
                                                    </TableCell>
                                                );
                                            })}
                                            <TableCell sx={{ fontFamily: "monospace" }}>
                                                {[first, last].map((value, i) => (
                                                    <Box key={i}>
                                                        {new Date(value).toLocaleTimeString("en-GB", {
                                                            timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hourCycle: "h23"
                                                        })}
                                                    </Box>
                                                ))}
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </Box>
                );
            })}
        </Paper>
    );
}

function StopTable({ stops }: Pick<LoaderData, "stops">) {
    return (
        <section>
            <Typography component="h2" variant="h5" sx={{ p: 1 }}>Nearby Bus Stops</Typography>
            {!stops.length ? <Typography>Bus Stops Unavailable</Typography> : (
                <Table size="small" aria-label="Nearby bus stops">
                    <TableHead>
                        <TableRow><TableCell>Bus Stop</TableCell><TableCell>Exit</TableCell><TableCell>Bus Services</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {stops.map(stop => (
                            <TableRow key={stop.code}>
                                <TableCell component="th" scope="row">
                                    <Link component={RouterLink} to={`/stop/${stop.code}`} underline="hover">{stop.code} {stop.name}</Link>
                                </TableCell>
                                <TableCell>{stop.exits.join(", ")}</TableCell>
                                <TableCell>
                                    {stop.services.map(group => (
                                        <Box component="span" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                            {group.map((service, i) => (
                                                <Link key={service} component={RouterLink} to={`/bus/${service}`} underline="hover">
                                                    {i ? service.replace(/^\d+/, "/") : service}
                                                </Link>
                                            ))}
                                        </Box>
                                    ))}
                                    {!stop.services.length && "—"}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </section>
    );
}

function StationTable({ stations }: Pick<LoaderData, "stations">) {
    return (
        <section>
            <Typography component="h2" variant="h5" sx={{ p: 1 }}>Index To Stations</Typography>
            <Table size="small" aria-label="Index To Stations">
                <TableHead><TableRow><TableCell>Train Station</TableCell><TableCell>Bus Services</TableCell></TableRow></TableHead>
                <TableBody>
                    {!stations.length && <TableRow><TableCell colSpan={2}>—</TableCell></TableRow>}
                    {stations.map(row => (
                        <TableRow key={row.name}>
                            <TableCell component="th" scope="row">
                                <Link component={RouterLink} to={`/station/${row.name.toLowerCase().replaceAll(" ", "-")}`} underline="hover">
                                    {row.code.split(/\s+/).map(code => (
                                        <Box component="span" key={code} sx={theme => ({
                                            color: lineMap[code.slice(0, 2)]?.light ?? "#999999",
                                            ...theme.applyStyles("dark", { color: lineMap[code.slice(0, 2)]?.dark ?? "#999999" })
                                        })}>{code}{" "}</Box>
                                    ))}
                                    {row.name}
                                </Link>
                            </TableCell>
                            <TableCell>
                                {row.services.map(group => (
                                    <Box component="span" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                        {group.map((service, i) => (
                                            <Link key={service} component={RouterLink} to={`/bus/${service}`}
                                                underline="hover">{i ? service.replace(/^\d+/, "/") : service}</Link>
                                        ))}
                                    </Box>
                                ))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </section>
    );
}

export default function Station({ loaderData: { station, network, now, stops, stations, tracks, trips } }: Route.ComponentProps) {
    const lrt = station.lines.every(line => line.endsWith("LRT"));
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to={lrt ? "/lrt" : "/mrt"} underline="hover">{lrt ? "LRT" : "MRT"}</Link>
                <Typography color="text.primary" aria-current="page">{station.name}</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" } }}>
                <Typography component="h1" variant="h3">
                    {station.name}
                </Typography>
                <Stack direction="row" sx={{ flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    {station.codes.map(code => {
                        const line = stationLines[code.slice(0, 2)];
                        const { light, dark } = lineMap[lines[line]];
                        return (
                            <Chip key={code} label={code} clickable component={RouterLink} to={`/${line.endsWith("LRT") ? "lrt" : "mrt"}?line=${line}`}
                                sx={theme => ({
                                    borderRadius: 1, fontSize: "1rem", bgcolor: dark,
                                    color: theme.palette.common.black,
                                    ...theme.applyStyles("dark", { bgcolor: light, color: theme.palette.common.white })
                                })} />
                        );
                    })}
                    {[station.chinese, station.malay, station.tamil].map(name => name && (
                        <Chip key={name} label={name} sx={{ borderRadius: 1, fontSize: "1rem" }} />
                    ))}
                </Stack>
            </Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    <StationMap station={station} network={network} tracks={tracks} trips={trips} />
                    <NextTrain key={station.name} station={station} now={now} />
                </Stack>
                <Paper role="region" aria-label="Bus connection indexes" tabIndex={0}
                    sx={{ flex: { md: 1 }, minWidth: 0, px: 1, contain: { md: "size" }, maxHeight: { xs: "75vh", md: "none" }, overflow: "auto" }}>
                    <StopTable stops={stops} />
                    <StationTable stations={stations} />
                </Paper>
            </Stack>
        </Container>
    );
}
