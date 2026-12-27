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
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import stationGroups from "../assets/stations.json";
import { crowdMap, headsigns, holidays, lineMap, lines, terminus, stationLines, storageUrl } from "../constants";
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
    const weekly: (NonNullable<TrainScheduleType["timings"]>[string][number] & { code: string; to?: string; regular: boolean })[] = [];
    const timings = new Map<string, TrainTimingType & { to?: string; via?: string; regular: boolean }>();
    const tracks: Record<string, Position[]> = {};
    const patterns = new Map<string, { lineCode: string; name: string; stops: [string, number, number][]; runs: [number, number][] }>();
    const locations = new Map<string, { coordinates: Position; lineCode: string }>();
    const platforms = new Map<string, { coordinates: Position; letters: Map<string, Set<string>> }>();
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
        for (const { geometry } of map?.features ?? []) {
            if (geometry.type === "LineString") network.features.push({ type: "Feature", geometry, properties: { lineCode } });
        }
        if (!schedule) return;
        for (const code of station.codes) for (const { destination, via, ...row } of schedule.timings?.[code] ?? []) {
            weekly.push({
                ...row, code, via,
                to: via ?? group?.stations.find(s => s.english === destination.split(" Service ")[0])?.code.split(" ").find(id => id.startsWith(code.slice(0, 2))),
                destination: via ? destination.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : destination,
                regular: terminus[line]?.some(name => name.toLowerCase() === destination.toLowerCase()) ?? false
            });
        }
        for (const [code, coordinates] of Object.entries(schedule.locations)) locations.set(code, { coordinates, lineCode });
        for (const [, offsets] of schedule.patterns) for (const [code, , , platform] of offsets) {
            if (!platform || !station.codes.includes(code)) continue;
            const coordinates = schedule.locations[code];
            if (!coordinates) continue;
            const key = coordinates.join();
            if (!platforms.has(key)) platforms.set(key, { coordinates, letters: new Map() });
            const { letters } = platforms.get(key)!;
            if (!letters.has(lineCode)) letters.set(lineCode, new Set());
            for (const letter of platform.split("/")) letters.get(lineCode)!.add(letter.trim());
        }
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
                    const next = stops[i + 1][0];
                    let via: string | undefined;
                    if (line === "CCL" && (destination === "Clockwise" || destination === "Anticlockwise")) {
                        const number = Number(code.slice(2));
                        via = destination === "Clockwise"
                            ? headsigns.CCL.findLast(id => Number(id.slice(2)) < number) ?? headsigns.CCL.at(-1)
                            : headsigns.CCL.find(id => Number(id.slice(2)) > number) ?? headsigns.CCL[0];
                    } else if (line === "BPLRT") {
                        const service = destination.replace(/^Choa Chu Kang /, "");
                        if (service === "Service A" || service === "Service B")
                            via = /^BP[1-6]$/.test(code) && Number(next.slice(2)) > Number(code.slice(2)) ? headsigns.BPLRT[service] : next;
                    } else if ((line === "SKLRT" || line === "PGLRT") && headsigns[line].some(prefix => next.startsWith(prefix))) via = next;
                    const key = JSON.stringify([start, code, platform, destination, via]);
                    const value = (start + base + departure) * 1000;
                    let row = timings.get(key);
                    if (!row) {
                        row = {
                            code, day: start * 1000, platform, via, first: value, last: value, trains: [],
                            to: via ?? group?.stations.find(s => s.english === destination.split(" Service ")[0])?.code.split(" ").find(id => id.startsWith(code.slice(0, 2))),
                            destination: via ? destination.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : destination,
                            regular: terminus[line]?.some(name => name.toLowerCase() === destination.toLowerCase()) ?? false
                        };
                        timings.set(key, row);
                    }
                    row.first = Math.min(row.first, value);
                    row.last = Math.max(row.last, value);
                    if (value + 6000 > now) row.trains.push({ arrival: (start + base + arrival) * 1000, departure: value });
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
    for (const [slug, rows] of names) {
        if (slug === params.station) continue;
        const ids = [...new Set(rows.flatMap(row => row.code.split(" ")))];
        for (const code of ids) {
            if (!locations.has(code)) continue;
            const { coordinates, lineCode } = locations.get(code)!;
            const shared = ids.filter(id => locations.get(id)?.coordinates.join() === coordinates.join());
            network.features.push({
                type: "Feature", geometry: { type: "Point", coordinates },
                properties: {
                    slug, name: rows[0].english, stationCodes: ids.join(" "), lineCode, station: code,
                    offset: [0, (shared.indexOf(code) - (shared.length - 1) / 2) * 24]
                }
            });
        }
    }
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
        station: {
            ...station, chinese, malay, tamil, weekly, timings: [...timings.values()],
            coordinates: station.codes.map(code => locations.get(code)?.coordinates).find(Boolean),
            platformGroups: [...platforms.values()].map(({ coordinates, letters }) => ({
                coordinates,
                labels: [...letters].flatMap(([lineCode, values]) => [...values].map(label => ({ lineCode, label })))
                    .sort((a, b) => a.label.localeCompare(b.label))
            }))
        },
        network, now, tracks, trips,
        stops: stops.map(stop => ({ ...stop, services: grouped.get(stop.services)! })),
        stations: stations.map(row => ({ ...row, services: grouped.get(row.services)! }))
    };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Station Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.station.codes.join(" ")} ${loaderData.station.name} | One Stop Transport` }];
}

function StationMap({ station, network, tracks, trips }: Pick<Route.ComponentProps["loaderData"], "station" | "network" | "tracks" | "trips">) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>();
    const container = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;

    useEffect(() => {
        if (!colorMode || !container.current || !station.coordinates) return;
        const center = station.coordinates as [number, number];
        const map = new maplibre.Map({
            container: container.current,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`, center, zoom: 17, attributionControl: false
        });
        const colors = Object.fromEntries(Object.entries(lineMap).map(([code, value]) => [code, value[colorMode]]));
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
        let disposed = false;
        map.once("load", async () => {
            await document.fonts.load("700 20px Inter", "NS12345").catch(() => {});
            if (disposed) return;
            map.addSource("network", {
                type: "geojson",
                data: { type: "FeatureCollection", features: network.features.filter(feature => feature.geometry.type === "LineString") }
            });
            map.addLayer({
                id: "routes", type: "line", source: "network",
                paint: {
                    "line-color": ["to-color", ["get", ["get", "lineCode"], ["literal", colors]], palette.primary.main],
                    "line-width": 4, "line-opacity": 0.82
                }
            });
            const context = new OffscreenCanvas(128, 56).getContext("2d")!;
            context.fillStyle = "#F8D45E";
            context.beginPath();
            context.roundRect(0, 0, 36, 36, 8);
            context.fill();
            map.addImage("exit", context.getImageData(0, 0, 36, 36), { pixelRatio: 2 });
            map.addSource("exits", {
                type: "geojson",
                data: { type: "FeatureCollection", features: network.features.filter(feature => feature.properties?.exit != null) }
            });
            map.addLayer({
                id: "exits", type: "symbol", source: "exits",
                layout: {
                    "icon-allow-overlap": true, "icon-ignore-placement": true,
                    "text-allow-overlap": true, "text-ignore-placement": true,
                    "icon-image": "exit", "text-field": ["get", "exit"], "text-size": 10
                },
                paint: { "text-color": "#222" }
            });
            context.font = "700 20px Inter, sans-serif";
            context.textAlign = "center";
            context.textBaseline = "middle";
            for (const key of ["stop", "station"] as const) {
                const id = `${key}s`;
                const features = network.features.filter(feature => feature.properties?.[key] != null);
                for (const { properties } of features) {
                    const code = properties![key];
                    if (map.hasImage(`${key}-${code}`)) continue;
                    const prefix = properties!.lineCode;
                    const width = key === "stop" ? 80 : Math.ceil(context.measureText(code).width) + 24;
                    const height = key === "stop" ? 40 : 36;
                    context.clearRect(0, 0, width, height);
                    context.beginPath();
                    context.roundRect(0, 0, width, height, 8);
                    context.fillStyle = key === "stop" ? "#A1D242" : lineMap[prefix]?.light ?? palette.primary.main;
                    context.fill();
                    context.fillStyle = key === "stop" || ["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF";
                    context.fillText(code, width / 2, height / 2);
                    map.addImage(`${key}-${code}`, context.getImageData(0, 0, width, height), { pixelRatio: 2 });
                }
                map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                map.addLayer({
                    id, type: "symbol", source: id,
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true,
                        "icon-image": `${key}-{${key}}`,
                        "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0]
                    }
                });
            }
            map.addSource("platforms", { type: "geojson", data: {
                type: "FeatureCollection",
                features: station.platformGroups.map(({ coordinates, labels }, index) => {
                    const badge = new OffscreenCanvas(labels.length * 40 - 4, 36).getContext("2d")!;
                    badge.font = "20px sans-serif";
                    badge.textAlign = "center";
                    badge.textBaseline = "middle";
                    labels.forEach(({ lineCode, label }, i) => {
                        const x = i * 40 + 18;
                        badge.beginPath();
                        badge.arc(x, 18, 18, 0, 2 * Math.PI);
                        badge.fillStyle = lineMap[lineCode]?.light ?? palette.primary.main;
                        badge.fill();
                        badge.fillStyle = ["CC", "CR", "CP"].includes(lineCode) ? "#222" : "#FFF";
                        badge.fillText(label, x, 18, 30);
                    });
                    map.addImage(`platform-${index}`, badge.getImageData(0, 0, badge.canvas.width, 36), { pixelRatio: 2 });
                    return {
                        type: "Feature" as const, geometry: { type: "Point" as const, coordinates },
                        properties: { index, station: true, stationCodes: station.codes.join(" "), name: station.name }
                    };
                })
            } });
            map.addLayer({
                id: "platforms", type: "symbol", source: "platforms",
                layout: {
                    "icon-allow-overlap": true, "icon-ignore-placement": true,
                    "icon-image": "platform-{index}"
                }
            });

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
                    "icon-allow-overlap": true, "icon-ignore-placement": true,
                    "icon-image": "train-{lineCode}", "icon-rotate": ["get", "bearing"],
                    "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport"
                }
            });
            setSource(map.getSource<maplibre.GeoJSONSource>("trains")!);
            const hover = (event: maplibre.MapMouseEvent) => {
                const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, {
                    layers: ["trains", "platforms", "stops", "stations"]
                })[0];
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
                } else if (data?.stop || data?.station) {
                    content.style.cssText = "color:#222";
                    content.replaceChildren();
                    for (const id of (data.stop ?? data.stationCodes).split(/\s+/)) {
                        const label = document.createElement("strong");
                        label.textContent = `${id} `;
                        const prefix = id.slice(0, 2);
                        if (data.stop) label.style.cssText = `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:4em;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222`;
                        else if (lineMap[prefix]) label.style.cssText = `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.5em;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:${lineMap[prefix].light};color:${["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"}`;
                        content.append(label);
                    }
                    content.append(data.name);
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
            map.on("click", ["trains", "platforms", "stops", "stations"], event => {
                const data = event.features?.[0]?.properties;
                if (data?.stop) navigate(`/stop/${data.stop}`);
                else if (data?.slug) navigate(`/station/${data.slug}`);
            });
        });
        return () => {
            disposed = true;
            clearInterval(timer);
            setSource(undefined);
            popup.remove();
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
        <Paper ref={container} role="region" aria-label={`Map of ${station.codes.join(" ")} ${station.name}, platforms ${station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ")}`} sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320, "& .maplibregl-popup-content": { padding: "5px" } }}>
            {!station.coordinates && <Typography sx={{ p: 2 }}>Map Unavailable</Typography>}
        </Paper>
    );
}

const stations = new Map(stationGroups.flatMap(group => group.stations.flatMap(({ english, code }) =>
    code.split(" ").map(code => [code, { name: english, previous: [] as string[], next: [] as string[] }] as const))));
for (const prefix of new Set([...stations.keys()].map(code => code.slice(0, 2)))) {
    const path = [...stations.keys()].filter(code => code.startsWith(prefix));
    if (["SE", "SW", "PE", "PW"].includes(prefix)) {
        path.unshift(prefix[0] + "TC");
        path.push(prefix[0] + "TC");
    }
    for (let i = 1; i < path.length; i++) {
        stations.get(path[i - 1])!.next.push(path[i]);
        stations.get(path[i])!.previous.push(path[i - 1]);
    }
}
for (const [from, to, side] of [["CC34", "CC4", "previous"], ["BP13", "BP6", "next"]] as const) {
    stations.get(from)!.next.push(to);
    stations.get(to)![side].push(from);
}

function NextTrain({ station, now }: Pick<Route.ComponentProps["loaderData"], "station" | "now">) {
    const [time, setTime] = useState(now);
    const [selection, setWeekly] = useState<boolean>();
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});
    const midnight = Math.floor((time + 28_800_000) / 86_400_000) * 86_400_000 - 28_800_000;
    const { lines: stationLines, codes } = station;
    const refresh = Math.floor(time / 600_000);
    const schedules = codes.map(code => {
        const timings = station.timings.filter(row => row.code === code);
        const day = timings.find(row => row.day < midnight && row.last + 6000 > time)?.day ?? midnight;
        const entries = timings.filter(row => row.day === day).map(row => ({
            week: undefined as typeof station.weekly[number] | undefined,
            ...row, times: row.trains.filter(train => train.departure + 6000 > time && train.arrival <= time + 3_600_000).slice(0, 3)
        }));
        return { code, day, entries };
    });
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length));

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
        <Paper component="section" aria-label="Train schedules" sx={{ maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}>
            <ToggleButtonGroup aria-label="Train schedules" value={weekly} size="small" exclusive
                sx={{ alignSelf: "center", my: 1, border: 1, borderColor: "divider", borderRadius: 6, p: 0.5,
                    "&& .MuiToggleButton-root": { border: 0, borderRadius: 5, py: 0.25, px: 1 },
                    "&& .Mui-selected": { bgcolor: "primary.main" } }}
                onChange={(_, value) => { if (value !== null) setWeekly(value); }}>
                <ToggleButton value={false}>Next Train</ToggleButton>
                <ToggleButton value={true}>First / Last Train</ToggleButton>
            </ToggleButtonGroup>
            <Box tabIndex={0} sx={{ overflow: "auto", px: 1 }}>
                {schedules.map(({ code, day, entries: daily }) => {
                    const entries = weekly ? daily : daily.filter(row => row.times.length);
                    const date = new Date(day + 28_800_000);
                    const current = holidays.includes(date.toISOString().slice(0, 10)) || !date.getUTCDay() ? "SUN" : date.getUTCDay() === 6 ? "SAT" : "WD";
                    const columns = ["WD", "SAT", "SUN"] as const;
                    if (weekly) {
                        for (const row of station.weekly.filter(item => item.code === code)) {
                            const match = entries.find(item => item.platform === row.platform && item.destination === row.destination && item.via === row.via);
                            if (match) match.week = row;
                            else entries.push({ ...row, day, first: 0, last: 0, trains: [], times: [], week: row });
                        }
                        entries.sort((a, b) => Number(!a.to) - Number(!b.to) || (a.to ?? "").localeCompare(b.to ?? "", "en", { numeric: true }) ||
                            a.platform.localeCompare(b.platform, "en", { numeric: true }) || a.destination.localeCompare(b.destination));
                    } else entries.sort((a, b) =>
                        a.platform.localeCompare(b.platform, "en", { numeric: true }) ||
                        Math.max(time, a.times[0].arrival) - Math.max(time, b.times[0].arrival) ||
                        a.times[0].departure - b.times[0].departure);
                    const comparable = weekly && entries.some(row => row.week?.[current]);
                    const departures = weekly ? entries.map(({ first, last, regular, week }) =>
                        [first, last].map((value, i) => {
                            if (!i && !regular) return;
                            const original = week?.[current]?.[i].replace(/^(..)(..)$/, "$1:$2");
                            const actual = value ? new Date(value + 28_800_000).toISOString().slice(11, 16) : undefined;
                            if (!comparable || original === actual) return { actual };
                            const minutes = original ? Number(original.slice(0, 2)) * 60 + Number(original.slice(3)) : 0;
                            const delta = (Math.floor((value - day) / 60_000) - minutes + 2160) % 1440 - 720;
                            return { actual, original, color: actual && (!original || (i ? delta > 0 : delta < 0)) ? "success.main" : "error.main" };
                        })
                    ) : [];
                    const rows: number[] = [];
                    for (let i = entries.length - 1; i >= 0; i--)
                        rows[i] = entries[i].platform === entries[i + 1]?.platform ? rows[i + 1] + 1 : 1;
                    const { light } = lineMap[code.slice(0, 2)];
                    const level = crowd[code]?.CrowdLevel ?? "NA";
                    return (
                        <Box key={code} sx={{ py: 1, textAlign: "center" }}>
                            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 1 }}>
                                {(["previous", "next"] as const).map(side => (
                                    <Stack key={side} sx={{ flex: 1, overflowWrap: "anywhere", order: side === "previous" ? -1 : 1, textAlign: side === "previous" ? "left" : "right" }}>
                                        {stations.get(code)?.[side].map(id => (
                                            <Link key={id} component={RouterLink} to={`/station/${stations.get(id)!.name.toLowerCase().replaceAll(" ", "-")}`} underline="hover"
                                                sx={{ display: "flex", alignItems: "center", flexDirection: side === "previous" ? "row" : "row-reverse", gap: 0.5 }}>
                                                {side === "previous" ? <ArrowBackIcon fontSize="small" /> : <ArrowForwardIcon fontSize="small" />}
                                                <Typography component="span" variant="inherit">
                                                    <Chip component="span" size="small" label={id} sx={{
                                                        display: "flex", ml: side === "next" ? "auto" : 0, width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                        fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                        position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                                        bgcolor: lineMap[id.slice(0, 2)]?.light,
                                                        color: ["CC", "CR", "CP"].includes(id.slice(0, 2)) ? "#222" : "#FFF"
                                                    }} />
                                                    {stations.get(id)!.name}
                                                </Typography>
                                            </Link>
                                        ))}
                                    </Stack>
                                ))}
                                <Stack direction={{ xs: "column", sm: "row" }} sx={{ alignItems: "center", maxWidth: "40%", columnGap: 1, rowGap: 0.75 }}>
                                    <Chip label={code} sx={{
                                        width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                        fontSize: "1em", fontWeight: 700, verticalAlign: "middle",
                                        position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                        bgcolor: light,
                                        color: ["CC", "CR", "CP"].includes(code.slice(0, 2)) ? "#222" : "#FFF"
                                    }} />
                                    <Chip size="small" sx={{
                                        height: "auto", minHeight: 24,
                                        "& .MuiChip-label": { whiteSpace: "normal", py: 0.25 }
                                    }}
                                        label={level === "NA" ? "Crowd Unavailable" : `${crowdMap[level].label} Crowd`}
                                        color={level === "l" ? "success" : level === "m" ? "warning" : level === "h" ? "error" : "default"} />
                                </Stack>
                            </Stack>
                            {!entries.length ? <Typography>{weekly ? "Schedule Unavailable" : "Next Train Unavailable"}</Typography> : (
                                <Table size="small" aria-label={`Train timings for ${code}`} sx={{ "& .MuiTableCell-root:not(.MuiTableCell-alignLeft)": { textAlign: "center" } }}>
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Platform</TableCell>
                                            <TableCell>To</TableCell>
                                            {weekly ? <>
                                                <TableCell />
                                                {columns.map(key => (
                                                    <TableCell key={key} sx={{ whiteSpace: "nowrap", bgcolor: key === current ? "action.selected" : undefined }}>
                                                        {key === current && departures.some(pair => pair.some(item => item?.color))
                                                            ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
                                                            : { WD: "Mon–Fri", SAT: "Sat", SUN: "Sun / PH" }[key]}
                                                    </TableCell>
                                                ))}
                                            </> : <TableCell colSpan={3}>Next</TableCell>}
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {entries.map(({ platform, destination, to, via, times, first, last, regular, week }, index) => (
                                            <TableRow key={`${platform}-${destination}-${via}`}>
                                                {entries[index - 1]?.platform !== platform && (
                                                    <TableCell rowSpan={rows[index]} sx={{ verticalAlign: "middle" }}>
                                                        {platform ? (
                                                            <Stack direction="row" sx={{ justifyContent: "center", flexWrap: "wrap", gap: "0.25em" }}>
                                                                {platform.split("/").map(letter => (
                                                                    <Chip key={letter} size="small" label={letter.trim()} sx={{
                                                                        fontSize: "1em", width: "1.75em", height: "1.75em", borderRadius: "50%", "& .MuiChip-label": { px: 0 },
                                                                        bgcolor: light, color: ["CC", "CR", "CP"].includes(code.slice(0, 2)) ? "#222" : "#FFF"
                                                                    }} />
                                                                ))}
                                                            </Stack>
                                                        ) : "—"}
                                                    </TableCell>
                                                )}
                                                <TableCell component="th" scope="row">
                                                    {via && <Typography component="div" variant="inherit">{destination} via</Typography>}
                                                    {to ? (
                                                        <Link component={RouterLink} to={`/station/${stations.get(to)!.name.toLowerCase().replaceAll(" ", "-")}`} underline="hover">
                                                            <Chip component="span" size="small" label={to} sx={{
                                                                mr: "0.5em", width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                                fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                                position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                                                bgcolor: lineMap[to.slice(0, 2)]?.light,
                                                                color: ["CC", "CR", "CP"].includes(to.slice(0, 2)) ? "#222" : "#FFF"
                                                            }} />
                                                            {via ? stations.get(via)!.name : destination}
                                                        </Link>
                                                    ) : destination}
                                                </TableCell>
                                                {weekly ? <>
                                                    <TableCell><Box>First</Box><Box>Last</Box></TableCell>
                                                    {columns.map(key => (
                                                        <TableCell key={key} sx={{ fontFamily: "monospace", bgcolor: key === current ? "action.selected" : undefined }}>
                                                            {departures[index].map((item, i) => {
                                                                if (key !== current) return <Box key={i}>{(item && week?.[key]?.[i].replace(/^(..)(..)$/, "$1:$2")) ?? "—"}</Box>;
                                                                return (
                                                                    <Box key={i} sx={{ whiteSpace: "nowrap" }}>
                                                                        {item?.original && <del>{item.original}</del>}{" "}
                                                                        {item?.color ? <Box component="strong" sx={{ color: item.color }}>{item.actual ?? "—"}</Box> : item?.actual ?? "—"}
                                                                    </Box>
                                                                );
                                                            })}
                                                        </TableCell>
                                                    ))}
                                                </> : [0, 1, 2].map(i => {
                                                    const train = times[i];
                                                    if (!train) return <TableCell key={i}>—</TableCell>;
                                                    const status = train.arrival === train.departure || train.departure <= time || train.arrival + 6000 <= time ? "Departs" : "Arrives";
                                                    const seconds = Math.ceil(((status === "Departs" ? train.departure : train.arrival) - time) / 1000);
                                                    return (
                                                        <TableCell key={i} sx={theme => ({
                                                            fontFamily: "monospace", whiteSpace: "pre", color: status === "Departs" ? "secondary.main" : "primary.main",
                                                            ...theme.applyStyles("dark", { color: status === "Departs" ? "secondary.light" : "primary.light" })
                                                        })}>
                                                            <Typography component="div" variant="caption">{status}</Typography>
                                                            <Box sx={{ minWidth: "3.5rem", textAlign: "center" }}>
                                                                {((seconds - 1) % 4 + 4) % 4 >= 2 && (regular && train.departure === first && "First" || train.departure === last && "Last")
                                                                    || (seconds <= 0 ? " Now " : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`.padStart(5, "0"))}
                                                            </Box>
                                                        </TableCell>
                                                    );
                                                })}
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </Box>
                    );
                })}
            </Box>
        </Paper>
    );
}

function StopTable({ stops }: Pick<Route.ComponentProps["loaderData"], "stops">) {
    return (
        <Stack component="section">
            {!stops.length ? <Typography>Bus Stops Unavailable</Typography> : (
                <Table size="small" aria-label="Nearby bus stops">
                    <TableHead>
                        <TableRow><TableCell sx={{ width: "11.5em", minWidth: "11.5em" }}>Bus Stop</TableCell><TableCell sx={{ minWidth: "4.75em", px: "0.5em" }}>Exit</TableCell><TableCell>Bus Services</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {stops.map(stop => (
                            <TableRow key={stop.code}>
                                <TableCell component="th" scope="row">
                                    <Link component={RouterLink} to={`/stop/${stop.code}`} underline="hover">
                                        <Stack component="span" direction="row" sx={{ gap: 0.5 }}>
                                            <Chip component="span" size="small" label={stop.code} sx={{
                                                width: "4em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                "& > .MuiChip-label": { px: "0.25em" },
                                                bgcolor: "#A1D242", color: "#222"
                                            }} />
                                        </Stack>
                                        {stop.name}
                                    </Link>
                                </TableCell>
                                <TableCell sx={{ px: "0.5em" }}>
                                    <Stack direction="row" sx={{ flexWrap: "wrap", gap: "0.25em" }}>
                                        {stop.exits.flatMap(exit => exit.split("/")).map(exit => (
                                            <Chip key={exit} size="small" label={exit} sx={{
                                                fontSize: "1em", minWidth: "1.75em", height: "1.75em", borderRadius: 1, "& .MuiChip-label": { px: 0.5 },
                                                bgcolor: "#F8D45E", color: "#222"
                                            }} />
                                        ))}
                                    </Stack>
                                </TableCell>
                                <TableCell>
                                    {stop.services.map(group => (
                                        <Typography component="span" variant="inherit" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                            {group.map((service, i) => (
                                                <Link key={service} component={RouterLink} to={`/bus/${service}`} underline="hover">
                                                    {i ? service.replace(/^\d+/, "/") : service}
                                                </Link>
                                            ))}
                                        </Typography>
                                    ))}
                                    {!stop.services.length && "—"}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Stack>
    );
}

function StationTable({ stations }: Pick<Route.ComponentProps["loaderData"], "stations">) {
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
                                        {row.code.split(/\s+/).map(code => {
                                            const prefix = code.slice(0, 2);
                                            return <Chip key={code} component="span" size="small" label={code} sx={{
                                                width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                "& > .MuiChip-label": { px: "0.25em" },
                                                bgcolor: lineMap[prefix].light,
                                                color: ["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"
                                            }} />;
                                        })}
                                    </Stack>
                                    {row.name}
                                </Link>
                            </TableCell>
                            <TableCell>
                                {row.services.map(group => (
                                    <Typography component="span" variant="inherit" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                        {group.map((service, i) => (
                                            <Link key={service} component={RouterLink} to={`/bus/${service}`}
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

export default function Station({ loaderData: { station, network, now, stops, stations, tracks, trips } }: Route.ComponentProps) {
    const [showStations, setShowStations] = useState(false);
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
                        const prefix = code.slice(0, 2);
                        const line = stationLines[prefix];
                        return (
                            <Chip key={code} label={code}
                                {...(line && { clickable: true, component: RouterLink, to: `/${line.endsWith("LRT") ? "lrt" : "mrt"}?line=${line}` })}
                                sx={{
                                    width: "3.5em", height: 32, flexShrink: 0, borderRadius: 1,
                                    fontSize: "1rem", fontWeight: 700, verticalAlign: "middle",
                                    position: "relative", top: "auto", "& > .MuiChip-label": { px: "0.25em" },
                                    bgcolor: lineMap[prefix].light,
                                    color: ["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"
                                }} />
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
                <Paper sx={{ flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75vh", md: "none" },
                    display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <ToggleButtonGroup aria-label="Bus connection indexes" value={showStations} size="small" exclusive
                        sx={{ alignSelf: "center", maxWidth: "100%", my: 1, border: 1, borderColor: "divider", borderRadius: 6, p: 0.5,
                            "&& .MuiToggleButton-root": { border: 0, borderRadius: 5, py: 0.25, px: 1 },
                            "&& .Mui-selected": { bgcolor: "primary.main" } }}
                        onChange={(_, value) => { if (value !== null) setShowStations(value); }}>
                        <ToggleButton value={false}>Nearby Bus Stops</ToggleButton>
                        <ToggleButton value={true}>Index To Stations</ToggleButton>
                    </ToggleButtonGroup>
                    <Box key={String(showStations)} tabIndex={0} sx={{ px: 1, overflow: "auto" }}>
                        {showStations ? <StationTable stations={stations} /> : <StopTable stops={stops} />}
                    </Box>
                </Paper>
            </Stack>
        </Container>
    );
}
