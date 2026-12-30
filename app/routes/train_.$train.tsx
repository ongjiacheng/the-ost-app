import { useNavigate, type LoaderFunctionArgs } from "react-router";

import Box from "@mui/material/Box";
import Container from "@mui/material/Container";

import Header from "../components/Header";
import Toggle from "../components/Toggle";
import TrainMap from "../components/train/TrainMap";
import TrainTable from "../components/train/TrainTable";
import { slugifyStation } from "../lib/format";
import { buildTrainTracks } from "../lib/map";
import { buildTrainTrips, getTrainLine, trainLines, trainStations } from "../lib/train";
import { fetchJson } from "../server/storage";

import type { Feature, FeatureCollection, Position } from "geojson";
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
    const now = Date.now() / 1000, network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const lines: Record<string, FeatureCollection> = {}, maps: Parameters<typeof buildTrainTracks>[0] = [];
    const trips = (await Promise.all(Object.keys(trainLines).map(async id => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: Record<string, Position[]>; directionalTracks?: boolean }>(
                `map/${id}.geojson`, { optional: true }
            ),
            !line || id === line ? fetchJson<TrainScheduleType>(`train/${id}.json`, { optional: true }) : Promise.resolve(null),
        ]);
        const group = getTrainLine(id)?.stations, prefix = trainLines[id].prefixes[0];
        if (map) {
            const built: Feature[] = map.features.map(({ properties, geometry }) => {
                if (geometry.type === "LineString") return { type: "Feature", geometry, properties: { line: id, lineCode: prefix } };
                const name: string = properties?.["name:en"] ?? properties?.name ?? "";
                const slug = geometry.type === "Point" ? slugifyStation(name) : undefined;
                const matches = (slug ? trainStations.get(slug) : undefined) ?? [];
                return {
                    type: "Feature", geometry,
                    properties: {
                        line: id, lineCode: prefix, name, slug: matches.length ? slug : undefined,
                        stationCodes: matches.map(s => s.code).join(" "), stationName: matches[0]?.english,
                        code: matches.find(s => group?.includes(s))?.code.split(" ")[0],
                    },
                };
            });
            if (!line) lines[id] = { type: "FeatureCollection", features: built };
            maps.push({ ...map, stations: group ?? [] });
            if (!line || id === line) network.features.push(...built);
        }
        return schedule ? buildTrainTrips(id, schedule, group, now) : [];
    }))).flat();
    return { network, line, tracks: buildTrainTracks(maps, trips), trips, lines };
}

export default function TrainLine({ loaderData }: Route.ComponentProps) {
    const navigate = useNavigate(), line = loaderData.line!, lrt = line.endsWith("LRT"), group = getTrainLine(line)!;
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
                        onChange={code => navigate(code === "all" ? (lrt ? "/lrt" : "/mrt") : `/train/${code.toLowerCase()}`, { preventScrollReset: true })}
                    />
                }
            />
            <TrainMap key={line} {...loaderData} />
            <Box sx={{ mt: 2 }}>
                <TrainTable table={group.stations} lrt={lrt} />
            </Box>
        </Container>
    );
}
