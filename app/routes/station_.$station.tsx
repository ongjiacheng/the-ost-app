import { useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import ConnectionTable from "../components/ConnectionTable";
import StationCaplet from "../components/StationCaplet";
import Toggle from "../components/Toggle";
import StationMap from "../components/station/StationMap";
import StationStops from "../components/station/StationStops";
import StationTimings from "../components/station/StationTimings";
import { lines } from "../constants";
import { buildRailTracks, formatTrainDestination, getChainDestination, getLineByPrefix, getPrevRuns, getTrainVia } from "../lib/rail";
import { getLineGroup, stationsBySlug } from "../lib/stations";
import { getActiveServices, getSgtMidnight } from "../lib/time";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, Position } from "geojson";
import type { StationIndexType, TrainScheduleType, TrainTimingType } from "../types";
import type { Route } from "./+types/station_.$station";

const terminus: Record<string, string[]> = {
    EWL: ["Pasir Ris", "Tuas Link", "Joo Koon", "Tanah Merah", "Changi Airport"],
    NSL: ["Jurong East", "Marina South Pier"],
    NEL: ["HarbourFront", "Punggol Coast"],
    CCL: ["Clockwise", "Anticlockwise", "Dhoby Ghaut", "Stadium", "Prince Edward Road"],
    DTL: ["Bukit Panjang", "Sungei Bedok"],
    TEL: ["Woodlands North", "Sungei Bedok"],
    BPLRT: ["Choa Chu Kang", "Choa Chu Kang Service A", "Choa Chu Kang Service B"],
    SKLRT: ["Sengkang", "SengKang East Loop (Inner)", "SengKang East Loop (Outer)", "SengKang West Loop (Inner)", "SengKang West Loop (Outer)"],
    PGLRT: ["Punggol", "Punggol East Loop (Inner)", "Punggol East Loop (Outer)", "Punggol West Loop (Inner)", "Punggol West Loop (Outer)"],
};

export async function loader({ params }: Route.LoaderArgs) {
    const now = Date.now();
    const names = stationsBySlug[params.station]?.[0];
    if (!names) throw new Response("Station not found", { status: 404 });
    const { chinese, malay, tamil } = names;
    const { exits = [], stops, stations, ...station } = (await fetchJson<StationIndexType>(`station/${params.station}.json`, {
        error: "Failed to fetch station",
    }))!;
    const network: FeatureCollection = {
        type: "FeatureCollection",
        features: exits.map(({ code, coordinates }) => ({ type: "Feature", geometry: { type: "Point", coordinates }, properties: { exit: code } })),
    };
    const midnight = getSgtMidnight(now / 1000);
    const weekly: (NonNullable<TrainScheduleType["timings"]>[string][number] & { code: string; to?: string; regular: boolean })[] = [];
    const timings = new Map<string, TrainTimingType & { to?: string; via?: string; regular: boolean }>();
    const tracks: Record<string, Position[]> = {};
    const patterns = new Map<string, { lineCode: string; name: string; stops: [string, number, number][]; runs: [number, number][] }>();
    const locations = new Map<string, { coordinates: Position; lineCode: string }>();
    const platforms = new Map<string, { coordinates: Position; letters: Map<string, Set<string>> }>();

    await Promise.all(station.lines.map(async line => {
        const lineCode = lines[line].prefixes[0];
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: typeof tracks; directionalTracks?: boolean }>(`map/${line}.geojson`, { optional: true }),
            fetchJson<TrainScheduleType>(`train/${line}.json`, { optional: true }),
        ]);
        const group = getLineGroup(line);
        if (map && schedule) {
            Object.assign(tracks, map.directionalTracks && map.tracks ? map.tracks : buildRailTracks(map.features, group?.stations ?? []));
        }
        for (const { geometry } of map?.features ?? []) {
            if (geometry.type === "LineString") network.features.push({ type: "Feature", geometry, properties: { lineCode } });
        }
        if (!schedule) return;
        for (const code of station.codes) {
            for (const { destination, via, ...row } of schedule.timings?.[code] ?? []) {
                weekly.push({
                    ...row,
                    code,
                    via,
                    to: via ?? group?.stations.find(s => s.english === destination.split(" Service ")[0])?.code.split(" ").find(id => id.startsWith(code.slice(0, 2))),
                    destination: via ? destination.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : destination,
                    regular: terminus[line]?.some(name => name.toLowerCase() === destination.toLowerCase()) ?? false,
                });
            }
        }
        for (const [code, coordinates] of Object.entries(schedule.locations)) locations.set(code, { coordinates, lineCode });
        for (const [, offsets] of schedule.patterns) {
            for (const [code, , , platform] of offsets) {
                if (!platform || !station.codes.includes(code)) continue;
                const coordinates = schedule.locations[code];
                if (!coordinates) continue;
                const key = coordinates.join();
                if (!platforms.has(key)) platforms.set(key, { coordinates, letters: new Map() });
                const { letters } = platforms.get(key)!;
                if (!letters.has(lineCode)) letters.set(lineCode, new Set());
                for (const letter of platform.split("/")) letters.get(lineCode)!.add(letter.trim());
            }
        }
        const previous = getPrevRuns(schedule.runs);
        const linked = schedule.runs.some(run => run[4] !== undefined);
        for (const start of [midnight - 86400, midnight, midnight + 86400]) {
            const active = getActiveServices(schedule.calendar, start);
            for (let r = 0; r < schedule.runs.length; r++) {
                const [id, service, index, base, next] = schedule.runs[r];
                if (!active.has(service)) continue;
                const [, stops] = schedule.patterns[index];
                const offset = previous[r] !== undefined
                    ? schedule.runs[previous[r]!][3] + schedule.patterns[schedule.runs[previous[r]!][2]][1].at(-1)![1]
                    : undefined;
                for (let i = 0; i < (linked && next === undefined ? stops.length : stops.length - 1); i++) {
                    const [code, arrival, departure, platform = ""] = stops[i];
                    if (!station.codes.includes(code)) continue;
                    const terminating = i === stops.length - 1;
                    const dest = getChainDestination(line, r, code, schedule.runs, schedule.patterns, group?.stations, linked);
                    const via = terminating ? undefined : getTrainVia(line, code, stops[i + 1][0], dest);
                    const key = JSON.stringify([start, code, platform, dest, via, terminating || undefined]);
                    const value = (start + base + (terminating ? arrival : departure)) * 1000;
                    let row = timings.get(key);
                    if (!row) {
                        row = {
                            code,
                            day: start * 1000,
                            platform,
                            via,
                            ...(terminating && { terminating }),
                            first: value,
                            last: value,
                            trains: [],
                            to: via ?? group?.stations.find(s => s.english === dest.split(" Service ")[0])?.code.split(" ").find(id => id.startsWith(code.slice(0, 2))),
                            destination: via ? dest.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : dest,
                            regular: terminus[line]?.some(name => name.toLowerCase() === dest.toLowerCase()) ?? false,
                        };
                        timings.set(key, row);
                    }
                    row.first = Math.min(row.first, value);
                    row.last = Math.max(row.last, value);
                    if (value + 6000 > now) {
                        row.trains.push({
                            arrival: (start + (i === 0 && offset !== undefined ? offset : base + arrival)) * 1000,
                            departure: value,
                        });
                    }
                }
                if (start + base + stops.at(-1)![1] < now / 1000) continue;
                const dest = getChainDestination(line, r, stops[0][0], schedule.runs, schedule.patterns, group?.stations, linked);
                const key = `${line}:${index}:${dest}`;
                if (!patterns.has(key)) {
                    patterns.set(key, {
                        lineCode,
                        name: formatTrainDestination(dest, stops.at(-1)![0], group?.stations),
                        stops: stops.map(([code, a, d]): [string, number, number] => [code, a, d]),
                        runs: [],
                    });
                }
                patterns.get(key)!.runs.push([start + base, Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2))]);
            }
        }
    }));

    for (const [slug, rows] of Object.entries(stationsBySlug)) {
        if (slug === params.station) continue;
        const ids = [...new Set(rows.flatMap(row => row.code.split(" ")))];
        for (const code of ids) {
            if (!locations.has(code)) continue;
            const { coordinates, lineCode } = locations.get(code)!;
            const shared = ids.filter(id => locations.get(id)?.coordinates.join() === coordinates.join());
            network.features.push({
                type: "Feature",
                geometry: { type: "Point", coordinates },
                properties: {
                    station: code,
                    slug,
                    stationCodes: ids.join(" "),
                    name: rows[0].english,
                    lineCode,
                    offset: [0, (shared.indexOf(code) - (shared.length - 1) / 2) * 24],
                },
            });
        }
    }

    const trips = [...patterns.values()];
    const neighbours: Record<string, string[]> = {};
    for (const key of Object.keys(tracks)) {
        const [a, b] = key.split("-");
        (neighbours[a] ??= []).push(b);
    }
    for (const { stops: patternStops } of trips) {
        for (let i = 1; i < patternStops.length; i++) {
            const [from, to] = [patternStops[i - 1][0], patternStops[i][0]];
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
            type: "Feature",
            geometry: { type: "Point", coordinates: stop.coordinates },
            properties: { stop: stop.code, name: stop.name },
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
            ...station,
            chinese,
            malay,
            tamil,
            weekly,
            timings: [...timings.values()],
            coordinates: station.codes.map(code => locations.get(code)?.coordinates).find(Boolean),
            platformGroups: [...platforms.values()].map(({ coordinates, letters }) => ({
                coordinates,
                labels: [...letters].flatMap(([lineCode, values]) => [...values].map(label => ({ lineCode, label })))
                    .sort((a, b) => a.label.localeCompare(b.label)),
            })),
        },
        network,
        now,
        tracks,
        trips,
        stops: stops.map(stop => ({ ...stop, services: grouped.get(stop.services)! })),
        stations: stations.map(row => ({ ...row, services: grouped.get(row.services)! })),
    };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Station Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.station.codes.join(" ")} ${loaderData.station.name} | One Stop Transport` }];
}

export default function Station({ loaderData: { station, network, now, stops, stations, tracks, trips } }: Route.ComponentProps) {
    const [show, setShow] = useState(false);
    const lrt = station.lines.every(line => line.endsWith("LRT"));
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to={lrt ? "/lrt" : "/mrt"} underline="hover">{lrt ? "LRT" : "MRT"}</Link>
                <Typography color="text.primary" aria-current="page">{station.name}</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" } }}>
                <Typography component="h1" variant="h3">{station.name}</Typography>
                <Stack direction="row" sx={{ flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    <StationCaplet
                        code={station.codes.join(" ")}
                        large
                        to={code => {
                            const line = getLineByPrefix(code.slice(0, 2));
                            return line ? `/train/${line.toLowerCase()}` : undefined;
                        }}
                    />
                    {[station.chinese, station.malay, station.tamil].map(name => name && (
                        <Chip key={name} label={name} sx={{ borderRadius: 1, fontSize: "1rem" }} />
                    ))}
                </Stack>
            </Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    <StationMap station={station} network={network} tracks={tracks} trips={trips} />
                    <StationTimings key={station.name} station={station} now={now} />
                </Stack>
                <Paper sx={{ flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75vh", md: "none" }, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                        <Typography>Index to</Typography>
                        <Toggle
                            ariaLabel="Bus connection indexes"
                            value={show}
                            options={[
                                { value: false, label: "Bus Stops" },
                                { value: true, label: "Stations" },
                            ]}
                            onChange={setShow}
                            sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                        />
                    </Stack>
                    <Box key={String(show)} tabIndex={0} sx={{ px: 1, overflow: "auto" }}>
                        {show
                            ? <ConnectionTable heading="Train Station" ariaLabel="Index To Stations" rows={stations} serviceHref={service => `/bus/${service}`} />
                            : <StationStops stops={stops} />}
                    </Box>
                </Paper>
            </Stack>
        </Container>
    );
}
