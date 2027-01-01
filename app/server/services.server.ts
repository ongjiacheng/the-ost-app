import type { Feature, FeatureCollection, LineString, Point, Position } from "geojson";
import { estimateBusDuration } from "../lib/bus/calls";
import { busCode, busPackage, getBusType } from "../lib/bus/catalog";
import { slugifyStation } from "../lib/format";
import { buildTrainTracks } from "../lib/geometry";
import { getTrainLine, getTrainStation, trainLines } from "../lib/train/catalog";
import { buildTrainTrips } from "../lib/train/runs";
import { fetchJson } from "./storage.server";
import type { BusRoute } from "../lib/bus/types";
import type { TrainSchedule } from "../lib/train/types";
import type { Hyperlapse, Timecode } from "../lib/video";

export async function loadBus(code: string) {
    if (!busCode.test(code)) throw new Response("Bus service not found", { status: 404 });
    const [bus, hyperlapses, maps, timecodes] = await Promise.all([
        fetchJson<BusRoute>(`bus/${code}.json`, { notFound: "Bus service not found", error: "Failed to fetch bus service." }),
        fetchJson<Hyperlapse[]>(`hyperlapse/${code}.json`, { optional: true }).then(data => data ?? []),
        fetchJson<FeatureCollection<LineString>>(`map/${code}.geojson`, { optional: true })
            .then(data => data ?? { type: "FeatureCollection" as const, features: [] }),
        Promise.all([1, 2].map(direction =>
            fetchJson<Timecode[]>(`timecodes/${code}_${direction}.json`, { optional: true })
        )).then(data => Object.fromEntries(data.flatMap((list, index) => list ? [[index + 1, list]] : []))),
    ]);
    if (!bus?.services?.length) throw new Response("Bus service not found", { status: 404 });
    const { stops: routes, services } = bus;
    const pack = busPackage.find(item => item.services.flat().includes(code));
    const category = getBusType(code)?.type;
    const base = [pack?.operator, category, "Bus Service", code].filter(Boolean).join(" ");
    const descriptions: Record<number, string> = Object.fromEntries(services.map(item => {
        const stops = routes.filter(s => s.Direction === item.Direction).sort((a, b) => a.StopSequence - b.StopSequence);
        const distance = stops.length ? Number((stops.at(-1)!.Distance - stops[0].Distance).toFixed(1)) : 0;
        const duration = stops.length ? Math.max(5, Math.round(estimateBusDuration(stops.length, distance) / 5) * 5) : 0;
        return [
            item.Direction,
            base
                + (item.OriginName && (item.LoopDesc || item.DestinationName)
                    ? ` connects ${item.OriginName} with ${item.LoopDesc || item.DestinationName}${item.LoopDesc ? " in a loop" : ""}`
                    : " operates in Singapore")
                + (stops.length ? `, covering ${stops.length} stops and ${distance} km in about ${duration} mins.` : "."),
        ];
    }));
    const description = descriptions[1] ?? descriptions[services[0].Direction];
    return { code, pack, category, description, descriptions, now: Date.now(), routes, services, hyperlapses, maps, timecodes };
}

export async function loadTrain(line?: string) {
    if (line !== undefined && !Object.hasOwn(trainLines, line)) throw new Response("Line not found", { status: 404 });
    const now = Date.now() / 1000, network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const lines: Record<string, FeatureCollection> = {}, maps: Parameters<typeof buildTrainTracks>[0] = [];
    const trips = (await Promise.all(Object.keys(trainLines).map(async id => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: Record<string, Position[]>; directionalTracks?: boolean }>(
                `map/${id}.geojson`, { optional: true }
            ),
            !line || id === line ? fetchJson<TrainSchedule>(`train/${id}.json`, { optional: true }) : Promise.resolve(null),
        ]);
        const group = getTrainLine(id)?.stations, prefix = trainLines[id].prefixes[0];
        if (map) {
            const built: Feature[] = map.features.map(({ properties, geometry }) => {
                if (geometry.type === "LineString") return { type: "Feature", geometry, properties: { line: id, lineCode: prefix } };
                const name: string = properties?.["name:en"] ?? properties?.name ?? "";
                const slug = geometry.type === "Point" ? slugifyStation(name) : undefined;
                const matches = (slug ? getTrainStation(slug) : undefined) ?? [];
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

export async function loadBusIndex() {
    return {
        stops: (await fetchJson<FeatureCollection<Point, { code: string; name: string }>>("bus.geojson", { error: "Failed to fetch bus stop map" }))!,
    };
}
