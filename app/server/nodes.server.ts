import type { Feature, FeatureCollection, LineString, Position } from "geojson";
import { groupBusServices, type StopIndex } from "../lib/bus";
import { expandRoadName } from "../lib/format";
import { buildBusTracks, buildTrainTracks, getSearchDistance } from "../lib/geometry";
import {
    getTrainLine,
    buildStationCodes,
    trainLines,
    trainStations,
    type StationIndex,
    type TrainSchedule,
    buildTrainTimings,
} from "../lib/train";
import { fetchJson } from "./storage.server";
import { nodeHref, type Coordinates, type SearchEntry, type Video } from "../lib/transport";

export async function loadStop(id: string) {
    if (!/^\d{5}$/.test(id)) throw new Response("Bus stop not found", { status: 404 });
    const { nearby, roads, stations, routes, services, ...stop } = (await fetchJson<StopIndex>(
        `stop/${id}.json`, { error: "Failed to fetch bus stop" }
    ))!;
    if (stop.road) stop.road = expandRoadName(stop.road);
    const maps = new Map(await Promise.all(
        services.map(async service => [
            service, await fetchJson<FeatureCollection<LineString>>(`map/${service}.geojson`, { optional: true }),
        ] as const)
    ));
    const features: Feature[] = [{
        type: "Feature", geometry: { type: "Point", coordinates: stop.coordinates }, properties: { stop: stop.code, name: stop.name },
    }];
    const points = new Map<string, { name: string; coordinates: Position }>();
    for (const { name, points: list } of [...nearby, ...stations]) {
        for (const { code, coordinates } of list ?? []) if (!points.has(code)) points.set(code, { name, coordinates });
    }
    for (const [code, { name, coordinates }] of points) {
        const shared = [...points].filter(([, point]) => point.coordinates.join() === coordinates.join());
        features.push({
            type: "Feature", geometry: { type: "Point", coordinates },
            properties: {
                station: code, name, lineCode: code.slice(0, 2),
                offset: [0, (shared.findIndex(([id]) => id === code) - (shared.length - 1) / 2) * 24],
            },
        });
    }
    const [lng, lat] = stop.coordinates;
    for (const { service, direction, distance, origin, endpoint } of routes) {
        const lines = (maps.get(service)?.features ?? []).filter(feature => Number(feature.properties?.direction) === direction);
        const tracks = buildBusTracks(lines, endpoint ? [] : [{ lng, lat, distance }], origin);
        for (const [index, coordinates] of tracks.entries()) {
            features.push({
                type: "Feature", geometry: { type: "LineString", coordinates },
                properties: { service, name: `Bus ${service}`, beforeStop: endpoint ? endpoint === "end" : index === 0 },
            });
        }
    }
    return {
        stop, network: { type: "FeatureCollection" as const, features }, now: Date.now(), nearby,
        roads: roads.map(row => ({ ...row, services: groupBusServices(row.services) })),
        stations: stations.map(({ name, code, services: list }) => ({ name, code, services: groupBusServices(list) })),
    };
}

export async function loadStation(slug: string) {
    const now = Date.now(), names = trainStations.get(slug)?.[0];
    if (!names) throw new Response("Station not found", { status: 404 });
    const [raw, index, videos] = await Promise.all([
        fetchJson<StationIndex>(`station/${slug}.json`, { error: "Failed to fetch station" }),
        fetchJson<SearchEntry[]>("index.json", { optional: true }),
        fetchJson<Video[]>("walking_tours.json", { optional: true }),
    ]);
    const { exits = [], stops, stations, ...station } = raw!;
    const segments: Feature[] = [], maps: Parameters<typeof buildTrainTracks>[0] = [];
    const fetched = await Promise.all(station.lines.map(async line => {
        const [map, schedule] = await Promise.all([
            fetchJson<FeatureCollection & { tracks?: Record<string, Position[]>; directionalTracks?: boolean }>(
                `map/${line}.geojson`, { optional: true }
            ),
            fetchJson<TrainSchedule>(`train/${line}.json`, { optional: true }),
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
    for (const [key, rows] of trainStations) {
        if (key === slug) continue;
        const ids = buildStationCodes(rows);
        for (const code of ids) {
            const point = locations.get(code);
            if (!point) continue;
            const shared = ids.filter(id => locations.get(id)?.coordinates.join() === point.coordinates.join());
            features.push({
                type: "Feature", geometry: { type: "Point", coordinates: point.coordinates },
                properties: {
                    station: code, slug: key, stationCodes: ids.join(" "), name: rows[0].english, lineCode: point.lineCode,
                    offset: [0, (shared.indexOf(code) - (shared.length - 1) / 2) * 24],
                },
            });
        }
    }
    const origin = (index ?? []).find(([, to]) => to === nodeHref("station", slug))?.[2];
    const aliases = (key: string) => {
        const rows = trainStations.get(key) ?? [];
        return [rows[0]?.english ?? key, ...buildStationCodes(rows)];
    };
    const nearby = origin && !Array.isArray(origin[0]) ? (index ?? []).flatMap(([, to, target]) => {
        if (!to.startsWith("/station/") || to === nodeHref("station", slug) || !target || Array.isArray(target[0])) return [];
        const key = to.slice("/station/".length), rows = trainStations.get(key);
        if (!rows) return [];
        const distance = getSearchDistance(origin as Coordinates, target);
        if (distance > 1000) return [];
        const video = (videos ?? []).find(item => [aliases(slug), aliases(key)].every(list => list.some(name => {
            const title = item.title.toLowerCase();
            return name.includes(" ") ? title.includes(name.toLowerCase()) : title.split(/[^a-z0-9]+/).includes(name.toLowerCase());
        })));
        return [{ code: buildStationCodes(rows).join(" "), name: rows[0].english, distance, video: video?.videoId, services: [] as string[][] }];
    }).sort((a, b) => a.distance - b.distance) : [];
    return {
        station: {
            ...station, chinese: names.chinese, malay: names.malay, tamil: names.tamil, weekly, timings, platformGroups,
            coordinates: station.codes.map(code => locations.get(code)?.coordinates).find(Boolean),
        },
        network: { type: "FeatureCollection" as const, features },
        now, tracks, trips, nearby,
        stops: stops.map(stop => ({ ...stop, services: groupBusServices(stop.services) })),
        stations: stations.map(row => ({ ...row, services: groupBusServices(row.services) })),
    };
}
