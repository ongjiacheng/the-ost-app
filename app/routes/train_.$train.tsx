import { useMemo, useState } from "react";
import { useNavigate, type LoaderFunctionArgs } from "react-router";

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";

import Header from "../components/Header";
import Toggle from "../components/Toggle";
import TrainMap from "../components/train/TrainMap";
import TrainTable from "../components/train/TrainTable";
import TrainVolume from "../components/train/TrainVolume";
import { useVolumeData } from "../hooks/useVolumeData";
import { buildTrainNetwork, buildTrainTracks, fillTrainTracks } from "../lib/map";
import { buildTrainTrips, getTrainLine, trainLines, trainStations } from "../lib/train";
import { computeTrainVolumes, getDestTrainStations, toTrainNodes } from "../lib/volume";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, Position } from "geojson";
import type { TrainScheduleType } from "../types";
import type { Route } from "./+types/train_.$train";

export function meta({ params }: Route.MetaArgs) {
    return [{
        title: `${(getTrainLine(params.train.toUpperCase())?.line ?? params.train)
            .replace(" MRT ", " ").replace(/ LRT Line$/, " LRT")} | One Stop Transport`,
    }];
}

export async function loader({ params }: LoaderFunctionArgs) {
    const line = params.train?.toUpperCase();
    if (line !== undefined && !Object.hasOwn(trainLines, line)) throw new Response("Line not found", { status: 404 });
    const now = Date.now() / 1000, tracks: Record<string, Position[]> = {};
    const network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const lines: Record<string, FeatureCollection> = {};
    const trips = (await Promise.all(Object.keys(trainLines).map(async id => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: typeof tracks; directionalTracks?: boolean }>(`map/${id}.geojson`, { optional: true }),
            !line || id === line ? fetchJson<TrainScheduleType>(`train/${id}.json`, { optional: true }) : Promise.resolve(null),
        ]);
        const group = getTrainLine(id)?.stations;
        if (map) {
            const built = buildTrainNetwork(id, map.features, group, trainStations);
            if (line) lines[id] = { type: "FeatureCollection", features: built };
            Object.assign(tracks, map.directionalTracks ? map.tracks : buildTrainTracks(map.features, group ?? []));
            if (!line || id === line) network.features.push(...built);
        }
        return schedule ? buildTrainTrips(id, schedule, group, now) : [];
    }))).flat();
    fillTrainTracks(tracks, trips);
    return { network, line, tracks, trips, lines };
}

export default function TrainLine({ loaderData }: Route.ComponentProps) {
    const navigate = useNavigate(), line = loaderData.line!, lrt = line.endsWith("LRT"), group = getTrainLine(line)!;
    const [journey, setJourney] = useState(false), [pick, setPick] = useState({ line, to: line });
    const dest = pick.line === line ? pick.to : line;
    const origins = useMemo(() => group.stations.map(s => ({ code: s.code.split(" ")[0] })), [group]);
    const dests = useMemo(
        () => (dest === line ? group.stations : getDestTrainStations(line, dest)).map(s => ({ code: s.code.split(" ")[0] })),
        [dest, group, line]
    );
    const volume = useVolumeData({ active: journey, mode: "train", origins, dests, line: dest === "ALL" ? "ALL" : line });
    const from = useMemo(() => toTrainNodes(loaderData.lines[line]), [loaderData.lines, line]);
    const target = useMemo<FeatureCollection | null>(() => {
        if (dest === line) return null;
        if (dest !== "ALL") return loaderData.lines[dest] ?? null;
        return {
            type: "FeatureCollection",
            features: Object.entries(loaderData.lines).filter(([id]) => id !== line).flatMap(([, fc]) => fc.features),
        };
    }, [dest, line, loaderData.lines]);
    const to = useMemo(() => toTrainNodes(
        dest === "ALL" ? [loaderData.lines[line], ...Object.entries(loaderData.lines).filter(([id]) => id !== line).map(([, fc]) => fc)]
            : loaderData.lines[dest]
    ), [dest, line, loaderData.lines]);
    const overlay = useMemo(() => journey && volume.data ? computeTrainVolumes(
        from, to, dest === line, loaderData.tracks, volume.data,
        { weekday: volume.weekday, day: volume.day, hour: volume.hour, days: volume.days },
        typeof volume.selected === "string" ? volume.selected : null, volume.flow,
        volume.estimated && (dest === line || dest === "ALL") ? volume.segments : undefined,
        volume.estimated && (dest === line || dest === "ALL") && volume.capacity && !Array.isArray(volume.capacity) ? volume.capacity : undefined
    ) : null, [
        dest, from, journey, line, loaderData.tracks, to, volume.capacity, volume.data, volume.day, volume.days,
        volume.estimated, volume.flow, volume.hour, volume.segments, volume.selected, volume.weekday,
    ]);
    const lock = dest !== line && volume.selected !== null && !(
        from.some(n => n.code === volume.selected) && to.some(n => n.code === volume.selected)
    );

    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: lrt ? "LRT" : "MRT", to: lrt ? "/lrt" : "/mrt" }, { label: line }]}
                title={group.line.replace(lrt ? " Line" : " MRT", "")} variant="h3"
                action={
                    <Toggle
                        ariaLabel="Line" value={line}
                        options={[
                            { value: "all", label: "All" },
                            ...Object.keys(trainLines).filter(code => code.endsWith("LRT") === lrt).map(code => ({ value: code, label: code })),
                        ]}
                        onChange={code => {
                            setJourney(false);
                            volume.setSelected(null);
                            if (code !== "all") setPick({ line: code, to: code });
                            navigate(code === "all" ? (lrt ? "/lrt" : "/mrt") : `/train/${code.toLowerCase()}`, { preventScrollReset: true });
                        }}
                    />
                }
            />
            <TrainMap
                key={line} {...loaderData} volume={overlay} target={target}
                onSelect={volume.setSelected} onFlow={volume.setFlow} lockFlow={lock}
            />
            <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                <Toggle
                    ariaLabel="Line view" value={journey}
                    options={[{ value: false, label: "Stations" }, { value: true, label: "Passenger Volumes" }]}
                    onChange={value => { setJourney(value); if (!value) volume.setSelected(null); }}
                />
            </Box>
            <Box sx={{ mt: 2 }}>
                {!journey && <TrainTable table={group.stations} lrt={lrt} />}
                {journey && (
                    <TrainVolume
                        line={line} target={dest} stations={group.stations} state={volume}
                        onTarget={next => { setPick({ line, to: next }); volume.setSelected(null); }}
                    />
                )}
            </Box>
        </Container>
    );
}
