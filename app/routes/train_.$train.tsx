import { useState } from "react";
import { useNavigate, type LoaderFunctionArgs } from "react-router";

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";

import Header from "../components/Header";
import TrainTable from "../components/train/TrainTable";
import TrainVolume from "../components/train/TrainVolume";
import Toggle from "../components/Toggle";
import TrainMap from "../components/train/TrainMap";
import { lines } from "../constants";
import { slugifyStation } from "../lib/format";
import { buildRailTracks, formatTrainDestination, getChainDestination } from "../lib/rail";
import { getLineGroup, stationsBySlug } from "../lib/stations";
import { getActiveServices, getSgtMidnight } from "../lib/time";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, Position } from "geojson";
import type { TrainScheduleType } from "../types";
import type { Route } from "./+types/train_.$train";

export function meta({ params }: Route.MetaArgs) {
    return [{
        title: `${(getLineGroup(params.train.toUpperCase())?.line ?? params.train)
            .replace(" MRT ", " ").replace(/ LRT Line$/, " LRT")} | One Stop Transport`,
    }];
}

export async function loader({ params }: LoaderFunctionArgs) {
    const line = params.train?.toUpperCase();
    if (line !== undefined && !Object.hasOwn(lines, line)) throw new Response("Line not found", { status: 404 });
    const now = Date.now() / 1000;
    const tracks: Record<string, Position[]> = {};
    const network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const trips = (await Promise.all((line ? [line] : Object.keys(lines)).map(async line => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: typeof tracks; directionalTracks?: boolean }>(`/map/${line}.geojson`, { optional: true }),
            fetchJson<TrainScheduleType>(`/train/${line}.json`, { optional: true }),
        ]);
        const group = getLineGroup(line)?.stations;
        if (map) Object.assign(tracks, map.directionalTracks ? map.tracks : buildRailTracks(map.features, group ?? []));
        for (const { properties, geometry } of map?.features ?? []) {
            if (geometry.type === "LineString") {
                network.features.push({ type: "Feature", geometry, properties: { line, lineCode: lines[line].prefixes[0] } });
                continue;
            }
            const name: string = properties?.["name:en"] ?? properties?.name ?? "";
            const slug = geometry.type === "Point" ? slugifyStation(name) : undefined;
            const matches = slug ? stationsBySlug[slug] ?? [] : [];
            network.features.push({
                type: "Feature",
                geometry,
                properties: {
                    line,
                    lineCode: lines[line].prefixes[0],
                    name,
                    slug: matches.length ? slug : undefined,
                    stationCodes: matches.map(s => s.code).join(" "),
                    stationName: matches[0]?.english,
                    code: matches.find(s => group?.includes(s))?.code.split(" ")[0],
                },
            });
        }
        if (!schedule) return [];
        const linked = schedule.runs.some(run => run[4] !== undefined);
        return [-1, 0, 1].flatMap(offset => {
            const start = getSgtMidnight(now, offset);
            const active = getActiveServices(schedule.calendar, start);
            const list = [];
            for (let r = 0; r < schedule.runs.length; r++) {
                const [id, service, index, base] = schedule.runs[r];
                if (!active.has(service)) continue;
                const [, stops] = schedule.patterns[index];
                if (start + base > now + 3600 || start + base + stops.at(-1)![1] < now) continue;
                list.push({
                    id,
                    start: start + base,
                    stops,
                    lineCode: lines[line].prefixes[0],
                    name: formatTrainDestination(
                        getChainDestination(line, r, stops[0][0], schedule.runs, schedule.patterns, group, linked), stops.at(-1)![0], group
                    ),
                    run: Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2)),
                });
            }
            return list;
        });
    }))).flat();

    let neighbours: Record<string, string[]> | undefined;
    for (const { stops } of trips) {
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
    }
    return { network, line, tracks, trips };
}

export default function Line({ loaderData }: Route.ComponentProps) {
    const navigate = useNavigate();
    const line = loaderData.line!;
    const lrt = line.endsWith("LRT");
    const group = getLineGroup(line)!;
    const [journey, setJourney] = useState(false);
    const [volume, setVolume] = useState<string | null>(null);
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: lrt ? "LRT" : "MRT", to: lrt ? "/lrt" : "/mrt" }, { label: line }]}
                title={group.line.replace(lrt ? " Line" : " MRT", "")}
                variant="h3"
                action={
                    <Toggle
                        ariaLabel="Line"
                        value={line}
                        options={[
                            { value: "all", label: "All" },
                            ...Object.keys(lines).filter(code => code.endsWith("LRT") === lrt).map(code => ({ value: code, label: code }))
                        ]}
                        onChange={code => {
                            setJourney(false);
                            navigate(code === "all" ? (lrt ? "/lrt" : "/mrt") : `/train/${code.toLowerCase()}`, { preventScrollReset: true });
                        }}
                    />
                }
            />
            <TrainMap key={line} {...loaderData} />
            <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                <Toggle
                    ariaLabel="Line view"
                    value={journey}
                    options={[{ value: false, label: "Stations" }, { value: true, label: "Passenger Volumes" }]}
                    onChange={value => {
                        setJourney(value);
                        if (value) setVolume(line);
                    }}
                />
            </Box>
            <Box sx={{ mt: 2 }}>
                {!journey && <TrainTable table={group.stations} lrt={lrt} />}
                <Box hidden={!journey}>{volume === line && <TrainVolume key={line} line={line} stations={group.stations} />}</Box>
            </Box>
        </Container>
    );
}
