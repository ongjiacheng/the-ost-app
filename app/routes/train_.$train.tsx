import Train from "../components/train/Train";
import { getCache, GTFS_TTL, loadCache } from "../lib/cache";
import { slugifyStation } from "../lib/format";
import { buildTrainTracks } from "../lib/map";
import { buildTrainTrips, getTrainLine, trainLines, trainStations } from "../lib/train";
import { fetchJson } from "../server/storage";

import type { Feature, FeatureCollection, Position } from "geojson";
import type { ClientLoaderFunctionArgs, LoaderFunctionArgs } from "react-router";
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
            lines[id] = { type: "FeatureCollection", features: built };
            maps.push({ ...map, stations: group ?? [] });
            if (!line || id === line) network.features.push(...built);
        }
        return schedule ? buildTrainTrips(id, schedule, group, now) : [];
    }))).flat();
    return { network, line, tracks: buildTrainTracks(maps, trips), trips, lines };
}

type TrainData = Awaited<ReturnType<typeof loader>>;

export async function clientLoader({ params, serverLoader }: ClientLoaderFunctionArgs): Promise<TrainData> {
    const line = params.train?.toUpperCase(), all = line ? getCache<TrainData>("train:ALL") : undefined;
    if (line && all?.lines[line]) {
        return {
            network: all.lines[line], line, tracks: all.tracks, lines: all.lines,
            trips: all.trips.filter(trip => trip.lineCode === trainLines[line].prefixes[0]),
        };
    }
    return loadCache(`train:${line ?? "ALL"}`, () => serverLoader() as Promise<TrainData>, GTFS_TTL);
}

export default function TrainLine({ loaderData }: Route.ComponentProps) {
    return <Train key={loaderData.line} mode={loaderData.line!.endsWith("LRT") ? "lrt" : "mrt"} mapData={loaderData} />;
}
