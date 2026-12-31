import { useEffect, useMemo, useState } from "react";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";

import ConnectionGrid from "../components/ConnectionGrid";
import Header from "../components/Header";
import StationCaplet from "../components/caplet/StationCaplet";
import Toggle from "../components/Toggle";
import StationMap from "../components/station/StationMap";
import StationStops from "../components/station/StationStops";
import StationTimings from "../components/station/StationTimings";
import VolumeGrid from "../components/volume/VolumeGrid";
import { useVolumeData } from "../hooks/useVolumeData";
import { groupBusServices } from "../lib/bus";
import { GTFS_TTL, loadCache, setCache } from "../lib/cache";
import { buildTrainTracks } from "../lib/map";
import { buildTrainTimings, getTrainLine, trainLines, trainStations } from "../lib/train";
import { buildNodeVolumes } from "../lib/volume";
import { fetchJson } from "../server/storage";

import type { Feature, FeatureCollection, Position } from "geojson";
import type { StationIndexType, TrainScheduleType } from "../types";
import type { Route } from "./+types/station_.$station";

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Station Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.station.codes.join(" ")} ${loaderData.station.name} | One Stop Transport` }];
}

export async function loader({ params }: Route.LoaderArgs) {
    const now = Date.now(), names = trainStations.get(params.station)?.[0];
    if (!names) throw new Response("Station not found", { status: 404 });
    const { exits = [], stops, stations, ...station } = (await fetchJson<StationIndexType>(
        `station/${params.station}.json`, { error: "Failed to fetch station" }
    ))!;
    const segments: Feature[] = [], maps: Parameters<typeof buildTrainTracks>[0] = [];
    const fetched = await Promise.all(station.lines.map(async line => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: Record<string, Position[]>; directionalTracks?: boolean }>(
                `map/${line}.geojson`, { optional: true }
            ),
            fetchJson<TrainScheduleType>(`train/${line}.json`, { optional: true }),
        ]);
        if (map && schedule) maps.push({ ...map, stations: getTrainLine(line)?.stations ?? [] });
        for (const { geometry } of map?.features ?? []) {
            if (geometry.type === "LineString") segments.push({ type: "Feature", geometry, properties: { lineCode: trainLines[line].prefixes[0] } });
        }
        return schedule ? { line, schedule } : null;
    }));
    const { weekly, timings, trips, locations, platformGroups } = buildTrainTimings(
        station.codes, fetched.filter((item): item is NonNullable<typeof item> => Boolean(item)), now
    );
    const tracks = buildTrainTracks(maps, trips);
    const features: Feature[] = [
        ...exits.map(({ code, coordinates }): Feature => ({ type: "Feature", geometry: { type: "Point", coordinates }, properties: { exit: code } })),
        ...segments,
        ...stops.map((stop): Feature => ({
            type: "Feature", geometry: { type: "Point", coordinates: stop.coordinates }, properties: { stop: stop.code, name: stop.name },
        })),
    ];
    for (const [slug, rows] of trainStations) {
        if (slug === params.station) continue;
        const ids = [...new Set(rows.flatMap(row => row.code.split(" ")))];
        for (const code of ids) {
            const point = locations.get(code);
            if (!point) continue;
            const shared = ids.filter(id => locations.get(id)?.coordinates.join() === point.coordinates.join());
            features.push({
                type: "Feature", geometry: { type: "Point", coordinates: point.coordinates },
                properties: {
                    station: code, slug, stationCodes: ids.join(" "), name: rows[0].english, lineCode: point.lineCode,
                    offset: [0, (shared.indexOf(code) - (shared.length - 1) / 2) * 24],
                },
            });
        }
    }
    return {
        station: {
            ...station, chinese: names.chinese, malay: names.malay, tamil: names.tamil, weekly, timings, platformGroups,
            coordinates: station.codes.map(code => locations.get(code)?.coordinates).find(Boolean),
        },
        network: { type: "FeatureCollection" as const, features },
        now, tracks, trips,
        stops: stops.map(stop => ({ ...stop, services: groupBusServices(stop.services) })),
        stations: stations.map(row => ({ ...row, services: groupBusServices(row.services) })),
    };
}

export function clientLoader({ params, serverLoader }: Route.ClientLoaderArgs) {
    return loadCache(`station:${params.station}`, serverLoader, GTFS_TTL);
}

export default function Station({ loaderData, params }: Route.ComponentProps) {
    const { station, network, now, stops, stations, tracks, trips } = loaderData;
    useEffect(() => { setCache(`station:${params.station}`, loaderData, GTFS_TTL, true); }, [loaderData, params.station]);
    const [tab, setTab] = useState<"stops" | "stations" | "volume">("stops"), [focus, setFocus] = useState<string | null>(null);
    const lrt = station.lines.every(line => line.endsWith("LRT"));
    const volume = useVolumeData({ active: tab === "volume", mode: "train", node: station.codes });
    const overlay = useMemo(() => tab === "volume" && volume.data ? buildNodeVolumes(
        "train",
        { code: station.codes[0], codes: station.codes.join(" "), name: station.name, coordinates: station.coordinates },
        volume.data, volume.nodes,
        { weekday: volume.weekday, day: volume.day, hour: volume.hour, days: volume.days }, volume.flow
    ) : null, [station, tab, volume.data, volume.day, volume.days, volume.flow, volume.hour, volume.nodes, volume.weekday]);
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: lrt ? "LRT" : "MRT", to: lrt ? "/lrt" : "/mrt" }, { label: station.name }]}
                title={station.name} variant="h3"
            >
                <StationCaplet
                    code={station.codes.join(" ")} large
                    to={code => {
                        const line = station.lines.find(id => trainLines[id].prefixes.includes(code.slice(0, 2)));
                        return line ? `/train/${line.toLowerCase()}` : undefined;
                    }}
                />
                {[station.chinese, station.malay, station.tamil].map(
                    name => name && <Chip key={name} label={name} sx={{ borderRadius: 1, fontSize: "1rem" }} />
                )}
            </Header>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    <StationMap
                        station={station} network={network} tracks={tracks} trips={trips} volume={overlay} focus={focus}
                        onFlow={next => { volume.setFlow(next); setFocus(null); }}
                        onClose={() => { setTab("stops"); setFocus(null); }}
                    />
                    <Box sx={{ display: tab === "volume" ? { xs: "none", md: "block" } : undefined }}>
                        <StationTimings key={station.name} station={station} trips={trips} now={now} />
                    </Box>
                </Stack>
                <Paper sx={{
                    flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75dvh", md: "none" },
                    display: "flex", flexDirection: "column", overflow: "hidden",
                }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                        <Toggle
                            ariaLabel="Station details" value={tab} onChange={next => { setTab(next); setFocus(null); }}
                            options={[
                                { value: "stops", label: "To Bus Stops" },
                                { value: "stations", label: "To Train Stations" },
                                { value: "volume", label: "Passenger Volume" },
                            ]}
                            sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                        />
                    </Stack>
                    {tab === "volume"
                        ? <VolumeGrid mode="train" volume={overlay} state={volume} focus={focus} onFocus={setFocus} />
                        : tab === "stations"
                            ? <ConnectionGrid
                                heading="Train Station" ariaLabel="Index To Stations" rows={stations} serviceHref={service => `/bus/${service}`}
                            />
                            : <StationStops stops={stops} />}
                </Paper>
            </Stack>
        </Container>
    );
}
