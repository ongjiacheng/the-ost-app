import type { Feature, FeatureCollection, LineString, Position } from "geojson";
import { groupBusServices } from "../../lib/bus/catalog";
import { expandRoadName } from "../../lib/format";
import { buildBusTracks, buildTrainTracks } from "../../lib/geometry";
import { buildStationNearby } from "../../lib/beta/train";
import { getTrainLine, stationCodes, trainLines, trainStations } from "../../lib/train/catalog";
import { buildTrainTimings } from "../../lib/train/timings";
import { fetchJson } from "../storage.server";
import type { SearchEntry } from "../../lib/search";
import type { Video } from "../../lib/video";
import type { StopIndex } from "../../lib/bus/types";
import type { StationIndex, TrainSchedule } from "../../lib/train/types";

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
        const ids = stationCodes(rows);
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
    return {
        station: {
            ...station, chinese: names.chinese, malay: names.malay, tamil: names.tamil, weekly, timings, platformGroups,
            coordinates: station.codes.map(code => locations.get(code)?.coordinates).find(Boolean),
        },
        network: { type: "FeatureCollection" as const, features },
        now, tracks, trips,
        nearby: buildStationNearby(slug, index ?? [], videos ?? []),
        stops: stops.map(stop => ({ ...stop, services: groupBusServices(stop.services) })),
        stations: stations.map(row => ({ ...row, services: groupBusServices(row.services) })),
    };
}
