import { useEffect, useMemo, useState, type ComponentProps } from "react";
import { useNavigate } from "react-router";

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import SubwayIcon from "@mui/icons-material/Subway";
import TramIcon from "@mui/icons-material/Tram";

import stations from "../../assets/stations.json";
import { useVolumeData } from "../../hooks/useVolumeData";
import { GTFS_TTL, setCache } from "../../lib/cache";
import { getTrainLine, trainLines } from "../../lib/train";
import { buildTrainVolumes } from "../../lib/volume";
import Header from "../Header";
import Toggle from "../Toggle";
import TrainMap from "./TrainMap";
import TrainTable from "./TrainTable";
import TrainVolume from "./TrainVolume";

import type { FeatureCollection, Position } from "geojson";

export type TrainProps = {
    mode: "mrt" | "lrt";
    mapData: ComponentProps<typeof TrainMap> & { lines: Record<string, FeatureCollection> };
};

const order = (lines: Record<string, FeatureCollection>, first: string) => {
    const keys = Object.keys(trainLines);
    return (first === "ALL" ? keys : [first, ...keys.filter(id => id !== first)]).map(id => lines[id]);
};

const pickStations = (line: string, first: string) => {
    if (line !== "ALL") return getTrainLine(line)?.stations ?? [];
    const lead = first === "ALL" ? "EWL" : first, list = [], seen = new Set<string>();
    for (const id of [lead, ...Object.keys(trainLines).filter(k => k !== lead)]) {
        for (const station of getTrainLine(id)?.stations ?? []) {
            if (seen.has(station.english)) continue;
            seen.add(station.english);
            list.push(station);
        }
    }
    return list;
};

const toNodes = (input: FeatureCollection | (FeatureCollection | undefined)[] | undefined) => {
    const list: { code: string; codes: string; name: string; coordinates: Position; lineCode: string }[] = [];
    const seen = new Set<string>(), names = new Set<string>();
    for (const collection of Array.isArray(input) ? input : [input]) {
        for (const { geometry, properties } of collection?.features ?? []) {
            if (geometry.type !== "Point" || !properties?.code) continue;
            const name = properties.stationName || properties.name;
            if (seen.has(properties.code) || (name && names.has(name))) continue;
            seen.add(properties.code);
            if (name) names.add(name);
            list.push({
                code: properties.code, codes: properties.stationCodes || properties.code,
                name, coordinates: geometry.coordinates, lineCode: properties.lineCode,
            });
        }
    }
    return list;
};

export default function Train({ mode, mapData }: TrainProps) {
    const navigate = useNavigate(), lrt = mode === "lrt", label = lrt ? "LRT" : "MRT", line = mapData.line;
    const group = line ? getTrainLine(line) : undefined;
    useEffect(() => { setCache(`train:${line ?? "ALL"}`, mapData, GTFS_TTL, true); }, [line, mapData]);
    const [journey, setJourney] = useState(false), [pick, setPick] = useState({ from: line ?? "ALL", to: line ?? "ALL" });
    const orig = pick.from, dest = pick.to, same = orig !== "ALL" && orig === dest;
    const origins = useMemo(() => pickStations(orig, dest).map(s => ({ code: s.code.split(" ")[0] })), [dest, orig]);
    const dests = useMemo(() => pickStations(dest, orig).map(s => ({ code: s.code.split(" ")[0] })), [dest, orig]);
    const volume = useVolumeData({ active: journey, mode: "train", origins, dests, line: same ? orig : "ALL" });
    const from = useMemo(() => toNodes(orig === "ALL" ? order(mapData.lines, dest) : mapData.lines[orig]), [dest, mapData.lines, orig]);
    const to = useMemo(() => toNodes(dest === "ALL" ? order(mapData.lines, orig) : mapData.lines[dest]), [dest, mapData.lines, orig]);
    const tracks = useMemo(() => {
        if (orig === "ALL" || dest === "ALL") return mapData.tracks;
        const prefixes = new Set([...trainLines[orig].prefixes, ...trainLines[dest].prefixes]);
        return Object.fromEntries(Object.entries(mapData.tracks).filter(([key]) => {
            const [a, b] = key.split("-");
            return prefixes.has(a.slice(0, 2)) && prefixes.has(b.slice(0, 2));
        }));
    }, [dest, mapData.tracks, orig]);
    const target = useMemo<FeatureCollection | null>(() => {
        if (orig === "ALL" || dest === "ALL") {
            return line ? { type: "FeatureCollection", features: Object.values(mapData.lines).flatMap(item => item.features) } : null;
        }
        if (same) return mapData.lines[orig] ?? null;
        return {
            type: "FeatureCollection",
            features: [...(mapData.lines[orig]?.features ?? []), ...(mapData.lines[dest]?.features ?? [])],
        };
    }, [dest, line, mapData.lines, orig, same]);
    const overlay = useMemo(() => journey && volume.data ? buildTrainVolumes(
        from, to, same, tracks, volume.data,
        { weekday: volume.weekday, day: volume.day, hour: volume.hour, days: volume.days },
        typeof volume.selected === "string" ? volume.selected : null, volume.flow,
        volume.estimated ? volume.segments : undefined,
        volume.estimated && volume.capacity && !Array.isArray(volume.capacity) ? volume.capacity : undefined
    ) : null, [
        from, journey, same, to, tracks, volume.capacity, volume.data, volume.day, volume.days,
        volume.estimated, volume.flow, volume.hour, volume.segments, volume.selected, volume.weekday,
    ]);
    const lock = orig !== dest && volume.selected !== null && !(
        from.some(n => n.code === volume.selected) && to.some(n => n.code === volume.selected)
    );

    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={line
                    ? [{ label: "Home", to: "/" }, { label, to: lrt ? "/lrt" : "/mrt" }, { label: line }]
                    : [{ label: "Home", to: "/" }, { label }]}
                title={group ? group.line.replace(lrt ? " Line" : " MRT", "") : label}
                variant={line ? "h3" : undefined}
                icon={line ? undefined : lrt
                    ? <TramIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    : <SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
                action={
                    <Toggle
                        ariaLabel="Line"
                        value={line ?? "all"}
                        options={[
                            { value: "all", label: "All" },
                            ...Object.keys(trainLines).filter(id => id.endsWith("LRT") === lrt).map(id => ({ value: id, label: id })),
                        ]}
                        onChange={id => {
                            if (id === (line ?? "all")) return;
                            navigate(id === "all" ? (lrt ? "/lrt" : "/mrt") : `/train/${id.toLowerCase()}`, { preventScrollReset: Boolean(line) });
                        }}
                    />
                }
            />
            <TrainMap
                {...mapData} volume={overlay} target={target}
                onSelect={volume.setSelected} onFlow={volume.setFlow} lockFlow={lock}
            />
            <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                <Toggle
                    ariaLabel="Train view" value={journey}
                    options={[{ value: false, label: "Stations" }, { value: true, label: "Passenger Volume" }]}
                    onChange={value => { setJourney(value); if (!value) volume.setSelected(null); }}
                />
            </Box>
            {!journey && (group ? (
                <Box sx={{ mt: 2 }}>
                    <TrainTable table={group.stations} lrt={lrt} />
                </Box>
            ) : stations.filter(item => item.line.endsWith(` ${label} Line`)).map(item => (
                <Stack component="section" key={item.line} sx={{ mt: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{item.line}</Typography>
                    <TrainTable table={item.stations} lrt={lrt} />
                </Stack>
            )))}
            {journey && (
                <Box sx={{ mt: 2 }}>
                    <TrainVolume
                        from={orig} to={dest} state={volume}
                        onFrom={next => {
                            setPick(prev => ({ from: next, to: line && next !== line ? line : prev.to }));
                            volume.setSelected(null);
                        }}
                        onTo={next => {
                            setPick(prev => ({ from: line && next !== line ? line : prev.from, to: next }));
                            volume.setSelected(null);
                        }}
                    />
                </Box>
            )}
        </Container>
    );
}
