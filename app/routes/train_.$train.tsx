import { useState } from "react";
import { useNavigate, type LoaderFunctionArgs } from "react-router";

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";

import Header from "../components/Header";
import Toggle from "../components/Toggle";
import TrainMap from "../components/train/TrainMap";
import TrainTable from "../components/train/TrainTable";
import TrainVolume from "../components/train/TrainVolume";
import { buildTrainNetwork, buildTrainTracks, fillTrainTracks } from "../lib/map";
import { buildTrainTrips, getTrainLine, trainLines, trainStations } from "../lib/train";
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
    const trips = (await Promise.all((line ? [line] : Object.keys(trainLines)).map(async id => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: typeof tracks; directionalTracks?: boolean }>(`map/${id}.geojson`, { optional: true }),
            fetchJson<TrainScheduleType>(`train/${id}.json`, { optional: true }),
        ]);
        const group = getTrainLine(id)?.stations;
        if (map) {
            Object.assign(tracks, map.directionalTracks ? map.tracks : buildTrainTracks(map.features, group ?? []));
            network.features.push(...buildTrainNetwork(id, map.features, group, trainStations));
        }
        return schedule ? buildTrainTrips(id, schedule, group, now) : [];
    }))).flat();
    fillTrainTracks(tracks, trips);
    return { network, line, tracks, trips };
}

export default function TrainLine({ loaderData }: Route.ComponentProps) {
    const navigate = useNavigate(), line = loaderData.line!, lrt = line.endsWith("LRT"), group = getTrainLine(line)!;
    const [journey, setJourney] = useState(false), [volume, setVolume] = useState<string | null>(null);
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
                            navigate(code === "all" ? (lrt ? "/lrt" : "/mrt") : `/train/${code.toLowerCase()}`, { preventScrollReset: true });
                        }}
                    />
                }
            />
            <TrainMap key={line} {...loaderData} />
            <Box sx={{ display: "flex", justifyContent: "center", mt: 2 }}>
                <Toggle
                    ariaLabel="Line view" value={journey}
                    options={[{ value: false, label: "Stations" }, { value: true, label: "Passenger Volumes" }]}
                    onChange={value => { setJourney(value); if (value) setVolume(line); }}
                />
            </Box>
            <Box sx={{ mt: 2 }}>
                {!journey && <TrainTable table={group.stations} lrt={lrt} />}
                <Box hidden={!journey}>{volume === line && <TrainVolume key={line} line={line} stations={group.stations} />}</Box>
            </Box>
        </Container>
    );
}
