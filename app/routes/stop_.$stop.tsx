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
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import abbreviations from "../assets/abbreviations.json";
import BusStopCode from "../components/BusStopCode";
import StationCode from "../components/StationCode";
import { holidays, lineMap, occupancyMap, storageUrl, typeMap } from "../constants";
import type { FeatureCollection, LineString, Position } from "geojson";
import type { BusArrivalType, StopIndexType } from "../types";
import type { Route } from "./+types/stop_.$stop";

maplibre.setWorkerUrl(workerUrl);

export async function loader({ params }: Route.LoaderArgs) {
    if (!/^\d{5}$/.test(params.stop)) throw new Response("Bus stop not found", { status: 404 });
    const response = await fetch(`${storageUrl}/stop/${params.stop}.json`);
    if (!response.ok) throw new Response("Failed to fetch bus stop", { status: response.status });
    const { nearby, roads, stations, routes, services, ...stop }: StopIndexType = await response.json();
    if (stop.road) stop.road = stop.road.split(/\s+/).map(word => (abbreviations as Record<string, string>)[word] ?? word).join(" ");
    const network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const maps = new Map(await Promise.all(services.map(async service => [service,
        await fetch(`${storageUrl}/map/${service}.geojson`).then(response => response.ok ? response.json() as Promise<FeatureCollection<LineString>> : null)
            .catch(() => null)
    ] as const)));
    network.features.push({
        type: "Feature", geometry: { type: "Point", coordinates: stop.coordinates },
        properties: { stop: stop.code, name: stop.name }
    });
    const stationsByCode = new Map<string, { name: string; coordinates: Position }>();
    for (const { name, points } of [...nearby, ...stations]) for (const { code, coordinates } of points ?? []) {
        if (!stationsByCode.has(code)) stationsByCode.set(code, { name, coordinates });
    }
    for (const [code, { name, coordinates }] of stationsByCode) {
        const shared = [...stationsByCode].filter(([, point]) => point.coordinates.join() === coordinates.join());
        network.features.push({
            type: "Feature", geometry: { type: "Point", coordinates },
            properties: {
                station: code, name, lineCode: code.slice(0, 2),
                offset: [0, (shared.findIndex(([id]) => id === code) - (shared.length - 1) / 2) * 24]
            }
        });
    }
    const [longitude, latitude] = stop.coordinates;
    for (const { service, direction, distance: mileage, origin, endpoint } of routes) {
        const segments = (maps.get(service)?.features ?? []).filter(feature => Number(feature.properties?.direction) === direction)
            .map(feature => feature.geometry.coordinates).filter(points => points.length > 1);
        const target = mileage / 111.32;
        let distance = 0, best = Infinity, split = 0, point: number[] = [];
        let start = endpoint === "end" ? segments.length : 0;
        for (const [index, points] of segments.entries()) {
            const [x, y] = segments[index - 1]?.at(-1) ?? origin;
            const last = points.at(-1)!;
            if (Math.hypot(last[0] - x, last[1] - y) < Math.hypot(points[0][0] - x, points[0][1] - y)) points.reverse();
            if (endpoint) continue;
            for (let i = 1; i < points.length; i++) {
                const [lng, lat] = points[i - 1];
                const dx = points[i][0] - lng, dy = points[i][1] - lat;
                const len = Math.hypot(dx, dy);
                if (!len) continue;
                const t = Math.max(0, Math.min(1, ((longitude - lng) * dx + (latitude - lat) * dy) / len ** 2));
                const px = lng + t * dx, py = lat + t * dy;
                const score = Math.hypot(px - longitude, py - latitude) + Math.abs(distance + t * len - target) * 0.01;
                if (score < best) [best, start, split, point] = [score, index, i, [px, py]];
                distance += len;
            }
        }
        if (!endpoint && !split) continue;
        if (split) {
            const points = segments[start];
            segments.splice(start, 1, [...points.slice(0, split), point], [point, ...points.slice(split)]);
            start++;
        }
        for (const [index, coordinates] of segments.entries()) {
            network.features.push({
                type: "Feature", geometry: { type: "LineString", coordinates }, properties: { service, name: `Bus ${service}`, beforeStop: index < start }
            });
        }
    }
    const grouped = new Map<string[], string[][]>();
    for (const row of [...roads, ...stations]) {
        const groups = new Map<string, string[]>();
        for (const service of new Set(row.services)) {
            const number = service.match(/^\d+/)?.[0] ?? service;
            if (!groups.has(number)) groups.set(number, []);
            groups.get(number)!.push(service);
        }
        grouped.set(row.services, [...groups.values()].map(group => group.sort()));
    }
    return {
        stop, network, now: Date.now(), nearby,
        roads: roads.map(row => ({ ...row, services: grouped.get(row.services)! })),
        stations: stations.map(({ name, code, services }) => ({ name, code, services: grouped.get(services)! }))
    };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Bus Stop Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.stop.code} ${loaderData.stop.name} | One Stop Transport` }];
}

function StopMap({ stop, network, services }: Pick<Route.ComponentProps["loaderData"], "stop" | "network"> & { services: BusArrivalType["Services"] | undefined }) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>();
    const container = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;

    useEffect(() => {
        if (!colorMode || !container.current || !stop.coordinates) return;
        const center = stop.coordinates as [number, number];
        const map = new maplibre.Map({
            container: container.current,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`, center, zoom: 17, attributionControl: { compact: true }
        });
        map.addControl(new maplibre.ScaleControl(), "top-right");
        map.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        map.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        map.addControl(new maplibre.FullscreenControl({ container: container.current }), "top-right");

        const popupText = document.createElement("span");
        popupText.style.color = "#222";
        const popupCode = document.createElement("strong");
        const popupName = document.createTextNode("");
        popupText.append(popupCode, popupName);
        const popup = new maplibre.Popup({ closeButton: false }).setDOMContent(popupText);
        let disposed = false;
        map.once("load", async () => {
            map.getContainer().querySelector<HTMLElement>(".maplibregl-compact-show > .maplibregl-ctrl-attrib-button")?.click();
            await document.fonts.load("700 40px Inter", "NS12345").catch(() => { });
            if (disposed) return;
            map.addSource("network", {
                type: "geojson",
                data: { type: "FeatureCollection", features: network.features.filter(feature => feature.geometry.type === "LineString") }
            });
            map.addLayer({
                id: "routes-before-stop", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], true],
                layout: { "line-cap": "round" },
                paint: { "line-color": "#A1D242", "line-width": 4, "line-opacity": 0.1, "line-dasharray": [0, 2] }
            });
            map.addLayer({
                id: "routes-after-stop", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], false],
                paint: { "line-color": "#A1D242", "line-width": 4 }
            });
            map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
            const context = new OffscreenCanvas(150, 60).getContext("2d")!;
            for (const color of [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]) {
                context.clearRect(0, 0, 32, 32);
                context.beginPath();
                context.arc(16, 16, 15, 0, 2 * Math.PI);
                context.fillStyle = color;
                context.fill();
                context.strokeStyle = "#FFF";
                context.lineWidth = 2;
                context.stroke();
                map.addImage(`bus-${color}`, context.getImageData(0, 0, 32, 32), { pixelRatio: 2 });
            }
            map.addLayer({
                id: "buses", type: "symbol", source: "buses", layout: {
                    "icon-allow-overlap": true, "icon-ignore-placement": true,
                    "text-allow-overlap": true, "text-ignore-placement": true,
                    "icon-image": "bus-{color}", "text-field": ["get", "service"],
                    "text-size": ["step", ["length", ["get", "service"]], 7, 3, 6, 4, 4.5]
                },
                paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] }
            });
            context.font = "700 40px Inter, sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            for (const key of ["station", "stop"] as const) {
                const id = `${key}s`;
                const features = network.features.filter(feature => feature.properties?.[key] != null);
                for (const { properties } of features) {
                    const code = properties![key];
                    if (map.hasImage(`${key}-${code}`)) continue;
                    const prefix = properties!.lineCode;
                    context.clearRect(0, 0, 150, 60);
                    context.beginPath();
                    context.roundRect(0, 0, 150, 60, key === "stop" ? 16 : { x: 15, y: 30 });
                    context.fillStyle = key === "stop" ? "#A1D242" : lineMap[prefix]?.light ?? palette.primary.main;
                    context.fill();
                    context.fillStyle = key === "stop" || ["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF";
                    context.fillText(String(code).replace(/^([A-Z]{2})(?=\d)/, "$1 "), 75, 30, 134);
                    map.addImage(`${key}-${code}`, context.getImageData(0, 0, 150, 60), { pixelRatio: 4 });
                }
                map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                map.addLayer({
                    id, type: "symbol", source: id,
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true,
                        "icon-image": `${key}-{${key}}`,
                        "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0]
                    }
                }, "buses");
            }
            setSource(map.getSource<maplibre.GeoJSONSource>("buses")!);
            const layers = ["routes-before-stop", "routes-after-stop", "buses", "stations", "stops"];
            map.on("mousemove", layers, event => {
                const data = event.features?.[0]?.properties;
                if (!data) return;
                map.getCanvas().style.cursor = data.stop ? "" : "pointer";
                const label = data.stop ?? data.station;
                popupCode.style.cssText = data.station
                    ? `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;white-space:nowrap;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:0.375em / 50%;line-height:1.5;margin-right:4px;background:${lineMap[data.lineCode].light};color:${["CC", "CR", "CP"].includes(data.lineCode) ? "#222" : "#FFF"}`
                    : data.stop ? `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222` : "";
                popupCode.textContent = String(label ?? "").replace(/^([A-Z]{2})(?=\d)/, "$1 ");
                popupName.data = data.service ?? data.name ?? "";
                popup.setOffset(10).setLngLat(event.lngLat).addTo(map);
            });
            map.on("mouseleave", layers, () => {
                map.getCanvas().style.cursor = "";
                popup.remove();
            });
            map.on("click", layers, event => {
                const data = event.features?.[0]?.properties;
                if (!data) return;
                if (data.station) navigate(`/station/${data.name.toLowerCase().replaceAll(" ", "-")}`);
                else if (data.service) navigate(`/bus/${data.service}`);
            });
        });
        return () => {
            disposed = true;
            setSource(undefined);
            popup.remove();
            map.remove();
        };
    }, [network, stop, colorMode, navigate, palette]);

    useEffect(() => {
        if (!source) return;
        const loadColors: Record<string, string> = { SEA: palette.success.main, SDA: palette.warning.main, LSD: palette.error.main };
        const features: FeatureCollection["features"] = [];
        for (const service of services ?? []) {
            for (const bus of [service.NextBus, service.NextBus2, service.NextBus3]) {
                const lng = Number(bus?.Longitude), lat = Number(bus?.Latitude);
                if (!lng || !lat || Math.abs(lng) > 180 || Math.abs(lat) > 90) continue;
                features.push({
                    type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] },
                    properties: { color: loadColors[bus.Load] ?? palette.text.disabled, service: String(service.ServiceNo) }
                });
            }
        }
        source.setData({ type: "FeatureCollection", features });
    }, [source, services, palette]);

    return (
        <Paper ref={container} role="region" aria-label="Map" sx={{ "& .maplibregl-user-location-dot::before": { content: "none" }, width: "100%", aspectRatio: "16 / 9", minHeight: 320, "& .maplibregl-popup-content": { padding: "5px" } }}>
            {!stop.coordinates && <Typography sx={{ p: 2 }}>Map Unavailable</Typography>}
        </Paper>
    );
}

function NextBus({ stop, now, services, onRefresh }: Pick<Route.ComponentProps["loaderData"], "stop" | "now"> & {
    services: BusArrivalType["Services"] | undefined;
    onRefresh: (arrival: Pick<BusArrivalType, "BusStopCode" | "Services">) => void;
}) {
    const { code } = stop;
    const arrivalRef = useRef<HTMLDivElement>(null);
    const { palette } = useTheme();
    const [selection, setWeekly] = useState<boolean>();
    const available = services?.some(service => [service.NextBus, service.NextBus2, service.NextBus3]
        .some(bus => Number.isFinite(Date.parse(bus?.EstimatedArrival))));
    const weekly = selection ?? (services !== undefined && !available);
    const [time, setTime] = useState(now);
    const refresh = Math.floor((time - now) / 20_000);

    useEffect(() => {
        const timer = setInterval(() => setTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);

    useEffect(() => {
        const controller = new AbortController();
        const { signal } = controller;
        fetch(`/api/bus-arrival?BusStopCode=${code}`, { signal })
            .then(response => {
                if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                return response.json();
            })
            .then(arrival => {
                if (signal.aborted) return;
                onRefresh({ BusStopCode: code, Services: arrival?.Services ?? [] });
            })
            .catch(error => {
                if (signal.aborted) return;
                console.error("Failed to fetch bus arrivals", error);
                onRefresh({ BusStopCode: code, Services: [] });
            });
        return () => controller.abort();
    }, [code, refresh, onRefresh]);

    useEffect(() => {
        if (!services || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        arrivalRef.current?.animate([{ borderColor: palette.secondary.light, offset: 0 }], 1000);
    }, [services, palette.secondary.light]);

    const day = new Date(time + (8 - 3) * 3_600_000);
    const current = !day.getUTCDay() || holidays.includes(day.toISOString().slice(0, 10)) ? "SUN" : day.getUTCDay() === 6 ? "SAT" : "WD";
    const columns = ["WD", "SAT", "SUN"] as const;
    const schedules = weekly ? Object.entries(stop.schedules ?? {})
        .map(([service, rows]) => [service, rows.filter((row, i) => !row.hidden && (row.destination !== code ||
            i !== rows.findLastIndex(item => item.origin === row.origin && item.destination === code)))] as const)
        .filter(([, rows]) => rows.length)
        .sort(([a], [b]) => a.localeCompare(b, "en", { numeric: true })) : [];

    return (
        <Paper ref={arrivalRef} component="section" aria-label="Bus schedules" sx={{ border: 1, borderColor: "transparent", maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                <ToggleButtonGroup aria-label="Bus schedules" value={weekly} size="small" exclusive
                    sx={{
                        border: 1, borderColor: "divider", borderRadius: 6, p: 0.5,
                        "&& .MuiToggleButton-root": { border: 0, borderRadius: 5, py: 0.25, px: 1 },
                        "&& .Mui-selected": { bgcolor: "primary.main" }
                    }}
                    onChange={(_, value) => { if (value !== null) setWeekly(value); }}>
                    <ToggleButton value={false}>Next</ToggleButton>
                    <ToggleButton value={true}>First / Last</ToggleButton>
                </ToggleButtonGroup>
                <Typography>Bus</Typography>
            </Stack>
            <Box key={String(weekly)} tabIndex={0} sx={{
                px: 1, overflow: "auto", outline: "2px solid transparent", outlineOffset: -2,
                "&:focus-visible": { outlineColor: "primary.main" }
            }}>
                {weekly ? !schedules.length ? <Typography role="status" sx={{ py: 1 }}>Schedule Unavailable</Typography> : (
                    <Table size="small" aria-label="First and last bus timings" sx={{ "& .MuiTableCell-root": { textAlign: "center", px: 1 } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Service</TableCell>
                                <TableCell />
                                {columns.map(key => (
                                    <TableCell key={key} sx={{ bgcolor: key === current ? "action.selected" : undefined }}>
                                        {{ WD: "Mon–Fri", SAT: "Sat", SUN: "Sun / PH" }[key]}
                                    </TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {schedules.map(([service, rows]) => rows.map((row, index) => (
                                <TableRow key={`${service}-${index}`}>
                                    <TableCell component="th" scope="row">
                                        <Link component={RouterLink} to={`/bus/${service}?stop=${code}&visit=${stop.schedules![service].indexOf(row) + 1}`} variant="h6" underline="hover">{service}</Link>
                                        {row.label && <Typography component="div" variant="caption">{row.label}</Typography>}
                                    </TableCell>
                                    <TableCell><Box>First</Box><Box>Last</Box></TableCell>
                                    {columns.map(key => (
                                        <TableCell key={key} sx={{ fontFamily: "monospace", bgcolor: key === current ? "action.selected" : undefined }}>
                                            {(["First", "Last"] as const).map(label => {
                                                const clock = row[`${key}_${label}Bus`]?.replace(":", "");
                                                return <Box key={label}>{/^\d{4}$/.test(clock) ? `${clock.slice(0, 2)}:${clock.slice(2)}` : "—"}</Box>;
                                            })}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            )))}
                        </TableBody>
                    </Table>
                ) : !services ? null : !available ? <Typography role="status" sx={{ py: 1 }}>Next Bus Unavailable</Typography> : (
                    <Table size="small" aria-label="Bus arrivals" sx={{ "& .MuiTableCell-root": { textAlign: "center", verticalAlign: "middle" } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Service</TableCell>
                                <TableCell colSpan={3}>Next</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {services.flatMap(service => {
                                const rows = stop.schedules?.[service.ServiceNo] ?? [];
                                const arrivals = [service.NextBus, service.NextBus2, service.NextBus3]
                                    .filter(bus => Number.isFinite(Date.parse(bus?.EstimatedArrival)))
                                    .map(bus => {
                                        const visits = [...rows.entries()].filter(([, row]) => row.origin === bus.OriginCode && row.destination === bus.DestinationCode);
                                        const match = rows.length === 1 ? [0, rows[0]] as const : visits.length === 1 ? visits[0]
                                            : visits.slice(0, -1).some(([, row]) => row.hidden) ? undefined : visits[Number(bus.VisitNumber) - 1];
                                        return { bus, schedule: match?.[1], visit: (match?.[0] ?? 0) + 1 };
                                    });
                                if (!arrivals.length || arrivals.some(item => !item.schedule?.label))
                                    return [{ service, label: undefined, arrivals }];
                                return rows.flatMap(row => {
                                    const group = arrivals.filter(item => item.schedule === row);
                                    return group.length ? [{ service, label: row.label, arrivals: group }] : [];
                                });
                            }).map(({ service, label, arrivals }) => (
                                <TableRow key={`${service.ServiceNo}-${label ?? ""}`}>
                                    <TableCell component="th" scope="row" sx={{ px: 1, py: 0.5 }}>
                                        <Link component={RouterLink} variant="h6" underline="hover" to={`/bus/${service.ServiceNo}?stop=${code}&visit=${arrivals[0]?.visit ?? 1}`}>
                                            {service.ServiceNo}
                                        </Link>
                                        {label && <Typography component="div" variant="caption">{label}</Typography>}
                                    </TableCell>
                                    {arrivals.map(({ bus, schedule }, i) => {
                                        const estimated = Date.parse(bus.EstimatedArrival);
                                        const seconds = Math.ceil((estimated - time) / 1000);
                                        let timer = seconds <= 0 ? " Now " : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`.padStart(5, "0");
                                        if (schedule && ((seconds - 1) % 4 + 4) % 4 >= 2 && (i === 0 || i === arrivals.length - 1)) {
                                            const day = new Date(estimated + (8 - 3) * 3_600_000);
                                            const prefix = !day.getUTCDay() || holidays.includes(day.toISOString().slice(0, 10)) ? "SUN" : day.getUTCDay() === 6 ? "SAT" : "WD";
                                            for (const label of ["First", "Last"] as const) {
                                                if (i !== (label === "First" ? 0 : arrivals.length - 1)) continue;
                                                const hhmm = schedule[`${prefix}_${label}Bus`]?.replace(":", "");
                                                if (!hhmm || !/^([01]\d|2[0-3])[0-5]\d$/.test(hhmm)) continue;
                                                const scheduled = ((+hhmm.slice(0, 2) + 24 - 3) % 24 * 60 + +hhmm.slice(2)) * 60_000;
                                                const delay = day.getTime() % 86_400_000 - scheduled;
                                                if (label === "First" ? delay <= 300_000 : delay >= -300_000) {
                                                    timer = label;
                                                    break;
                                                }
                                            }
                                        }
                                        const load = occupancyMap[bus?.Load];
                                        const description = `${typeMap[bus?.Type] ?? "Bus"} · ${load ? load + " Occupancy" : "Occupancy Unavailable"}`;
                                        return (
                                            <TableCell key={i} sx={{ p: 0.5 }}>
                                                <Stack direction={{ xs: "column", sm: "row" }}
                                                    sx={{ alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 0.5 }}>
                                                    <Typography sx={{ fontFamily: "monospace", whiteSpace: "pre", minWidth: "3.5rem", textAlign: "center" }}>
                                                        {timer}
                                                    </Typography>
                                                    {(bus.Type || load) && (
                                                        <Chip label={typeMap[bus.Type] ?? (bus.Type || "Bus")} sx={{ width: "4rem", flexShrink: 0 }}
                                                            size="small" title={description} aria-label={description}
                                                            color={bus.Load === "SEA" ? "success" :
                                                                bus.Load === "SDA" ? "warning" : bus.Load === "LSD" ? "error" : "default"} />
                                                    )}
                                                </Stack>
                                            </TableCell>
                                        );
                                    })}
                                    {Array.from({ length: 3 - arrivals.length }, (_, i) => <TableCell key={`empty-${i}`}>—</TableCell>)}
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                )}
            </Box>
        </Paper>
    );
}

function RoadTable({ roads, stop }: Pick<Route.ComponentProps["loaderData"], "roads" | "stop">) {
    return (
        <Stack component="section">
            <Table size="small" aria-label="Index To Roads">
                <TableHead><TableRow><TableCell>Road</TableCell><TableCell>Bus Services</TableCell></TableRow></TableHead>
                <TableBody>
                    {!roads.length && <TableRow><TableCell colSpan={2}>—</TableCell></TableRow>}
                    {roads.map(row => (
                        <TableRow key={row.name}>
                            <TableCell component="th" scope="row">{row.name}</TableCell>
                            <TableCell>
                                {row.services.map(group => (
                                    <Typography component="span" variant="inherit" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                        {group.map((service, i) => (
                                            <Link key={service} component={RouterLink} to={`/bus/${service}?stop=${stop.code}&visit=${(stop.schedules?.[service]?.findIndex(row => !row.hidden) ?? -1) + 1}`}
                                                underline="hover">{i ? service.replace(/^\d+/, "/") : service}</Link>
                                        ))}
                                    </Typography>
                                ))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Stack>
    );
}

function StationTable({ stations, stop }: Pick<Route.ComponentProps["loaderData"], "stations" | "stop">) {
    return (
        <Stack component="section">
            <Table size="small" aria-label="Index To Stations">
                <TableHead><TableRow><TableCell>Train Station</TableCell><TableCell>Bus Services</TableCell></TableRow></TableHead>
                <TableBody>
                    {!stations.length && <TableRow><TableCell colSpan={2}>—</TableCell></TableRow>}
                    {stations.map(row => (
                        <TableRow key={row.name}>
                            <TableCell component="th" scope="row">
                                <Link component={RouterLink} to={`/station/${row.name.toLowerCase().replaceAll(" ", "-")}`} underline="hover"
                                    sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em", whiteSpace: "nowrap" }}>
                                    <Stack component="span" direction="row" sx={{ gap: 0.5 }}>
                                        {row.code.split(/\s+/).map(code => <StationCode key={code} code={code} />)}
                                    </Stack>
                                    {row.name}
                                </Link>
                            </TableCell>
                            <TableCell>
                                {row.services.map(group => (
                                    <Typography component="span" variant="inherit" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                        {group.map((service, i) => (
                                            <Link key={service} component={RouterLink} to={`/bus/${service}?stop=${stop.code}&visit=${(stop.schedules?.[service]?.findIndex(row => !row.hidden) ?? -1) + 1}`}
                                                underline="hover">{i ? service.replace(/^\d+/, "/") : service}</Link>
                                        ))}
                                    </Typography>
                                ))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Stack>
    );
}

export default function Stop({ loaderData: { stop, network, now, nearby, roads, stations } }: Route.ComponentProps) {
    const [showRoads, setShowRoads] = useState(false);
    const [live, setLive] = useState<Pick<BusArrivalType, "BusStopCode" | "Services">>();
    const services = live?.BusStopCode === stop.code ? live.Services : undefined;
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/bus" underline="hover">Bus</Link>
                <Typography color="text.primary" aria-current="page">{stop.code}</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" } }}>
                <Typography component="h1" variant="h3">{stop.name}</Typography>
                <Stack direction="row" sx={{ flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    <BusStopCode code={stop.code} large />
                    {stop.road && <Chip label={stop.road} sx={{ borderRadius: 1, fontSize: "1rem" }} />}
                    {nearby.flatMap(row => row.exits.map(exit => (
                        <Chip key={row.code + exit} clickable component={RouterLink} to={`/station/${row.name.toLowerCase().replaceAll(" ", "-")}`}
                            label={<>
                                {row.code.split(/\s+/).map((text, index) => (
                                    <StationCode key={index} code={text} />
                                ))}
                                {row.name} Exit {exit}
                            </>} sx={{ borderRadius: 1, fontSize: "1rem", height: "auto", minHeight: 32, "& > .MuiChip-label": { display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", whiteSpace: "normal" } }} />
                    )))}
                </Stack>
            </Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    <StopMap stop={stop} network={network} services={services} />
                    <NextBus key={stop.code} stop={stop} now={now} services={services} onRefresh={setLive} />
                </Stack>
                <Paper sx={{
                    flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75vh", md: "none" },
                    display: "flex", flexDirection: "column", overflow: "hidden"
                }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                        <Typography>Index to</Typography>
                        <ToggleButtonGroup aria-label="Bus connection indexes" value={showRoads} size="small" exclusive
                            sx={{
                                border: 1, borderColor: "divider", borderRadius: 6, p: 0.5,
                                "&& .MuiToggleButton-root": { border: 0, borderRadius: 5, py: 0.25, px: 1 },
                                "&& .Mui-selected": { bgcolor: "primary.main" }
                            }}
                            onChange={(_, value) => { if (value !== null) setShowRoads(value); }}>
                            <ToggleButton value={false}>Stations</ToggleButton>
                            <ToggleButton value={true}>Roads</ToggleButton>
                        </ToggleButtonGroup>
                    </Stack>
                    <Box key={String(showRoads)} tabIndex={0} sx={{ px: 1, overflow: "auto" }}>
                        {showRoads ? <RoadTable roads={roads} stop={stop} /> : <StationTable stations={stations} stop={stop} />}
                    </Box>
                </Paper>
            </Stack>
        </Container>
    );
}
