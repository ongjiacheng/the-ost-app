import { Readable } from "node:stream";

import { Storage } from "@google-cloud/storage";
import csv from "csv-parser";
import { unzipSync } from "fflate";

import abbreviations from "../assets/abbreviations.json";
import nearbyStations from "../assets/nearby_stations.json";
import stations from "../assets/stations.json";

import { headsigns, lines, stationLines, storageUrl } from "../constants";

import type { Feature, LineString, Point, Position } from "geojson";
import type { BusDatamallType, BusGeoJsonType, BusRouteType, BusStopType, StationIndexType, StopIndexType, HyperlapseType, OpenStreetMapType, TrainScheduleType, TrainStationType, TrainTripType, YouTubeType } from "../types";
import type { Route } from "./+types/api.update";

async function fetchYouTube(playlistId: string) {
    const endpoint = process.env.YOUTUBE_PLAYLIST_URL;
    const apiKey = process.env.YOUTUBE_API_KEY;
    if (!endpoint || !apiKey) throw new Error("Missing YouTube API configuration.");

    const items: YouTubeType[] = [];
    let pageToken: string | undefined;
    do {
        const url = new URL(endpoint);
        url.searchParams.set("part", "snippet");
        url.searchParams.set("playlistId", playlistId);
        url.searchParams.set("maxResults", "50");
        url.searchParams.set("key", apiKey);
        if (pageToken) url.searchParams.set("pageToken", pageToken);

        const response = await fetch(url).catch(error => {
            console.error("Failed to fetch YouTube playlist", error);
            throw error;
        });
        if (!response.ok) throw new Error(`Failed to fetch YouTube playlist: ${response.status}`);
        const data: { items?: YouTubeType[]; nextPageToken?: string } = await response.json();
        items.push(...(data.items ?? []));
        pageToken = data.nextPageToken;
    } while (pageToken);

    return items.map(({ snippet }) => ({
        channelTitle: snippet.videoOwnerChannelTitle ?? "",
        position: snippet.position,
        publishedAt: snippet.publishedAt,
        title: snippet.title,
        videoId: snippet.resourceId.videoId,
    }));
}

async function buildBusHyperlapse(bucket: ReturnType<Storage["bucket"]>) {
    const playlistId = process.env.HYPERLAPSE_PLAYLIST_ID;
    if (!playlistId) throw new Error("Missing HYPERLAPSE_PLAYLIST_ID.");
    const videos = await fetchYouTube(playlistId);
    const files = new Map<string, HyperlapseType[]>();

    for (const video of videos) {
        const serviceNo = video.title.match(
            /(?:Trunk|Feeder|Jurong Industrial|Limited-Stop|Express|City Direct|Bus|Route|Service)\s+(\d+[A-Za-z]?)/i
        )?.[1];
        if (!serviceNo) continue;

        const explicitDirection = video.title.match(/Direction\s+(\d+)/i)?.[1];
        const peak = video.title.match(/(Morning|Evening) Peak/i)?.[1].toLowerCase();
        const direction = Number(explicitDirection ?? (peak === "evening" ? "2" : "1"));

        const group = files.get(serviceNo) ?? [];
        group.push({
            ...video,
            ServiceNo: serviceNo,
            Direction: direction,
        });
        files.set(serviceNo, group);
    }

    await Promise.all([...files].map(([serviceNo, data]) =>
        bucket.file(`hyperlapse/${serviceNo}.json`).save(JSON.stringify(data), { gzip: true, metadata: { cacheControl: "no-cache" } })));
}

async function* fetchOpenStreetMap(ids: number[]) {
    for (const id of ids) {
        const url = `https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`;
        const options = {
            headers: { "User-Agent": "OneStopTransport/1.0" },
        };
        const fetchRelation = () => fetch(url, options).catch(error => {
            console.error(`Failed to fetch OSM relation ${id}`, error);
            throw error;
        });
        let response = await fetchRelation();
        if (response.status === 509) {
            console.log(`Retrying OSM relation ${id} in 10 seconds`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            response = await fetchRelation();
        }
        if (!response.ok) throw new Error(`Failed to download OSM relation ${id}: ${response.status}`);
        const data: { elements: OpenStreetMapType[] } = await response.json();
        const relation = data.elements.find(element => element.type === "relation" && element.id === id);
        if (!relation || relation.type !== "relation") throw new Error(`Missing OSM relation ${id}`);
        console.log(`Read OSM relation ${id}: ${relation.tags?.ref ?? relation.tags?.name ?? "unnamed"} (${data.elements.length} elements)`);
        yield { relation, elements: data.elements };
    }
}

export function buildRailTracks(features: Feature[], stations: TrainStationType[]) {
    const codes = new Map<string, string>();
    const routes = new Map<number, Position[][]>();
    const tracks: Record<string, Position[]> = {};
    function slug(name: string) {
        return name.replace(/ (?:\([A-Z]+\d+\)|- .*Loop.*)$/, "").toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "");
    }
    const byName = new Map(stations.map(s => [slug(s.english), s.code]));
    for (const { geometry, properties } of features) {
        if (geometry.type === "Point") {
            const code = byName.get(slug(properties?.["name:en"] ?? properties?.name ?? ""));
            if (code) codes.set(geometry.coordinates.join(), code);
        } else if (geometry.type === "LineString" && properties?.relation != null) {
            const ways = routes.get(properties.relation) ?? [];
            ways.push(geometry.coordinates);
            routes.set(properties.relation, ways);
        }
    }

    const paths: Position[][] = [];
    for (const ways of routes.values()) {
        let path: Position[] = [];
        for (const [i, way] of ways.entries()) {
            const last = path.at(-1)?.join();
            const next = ways[i + 1];
            if (last && last !== way[0].join() && last !== way.at(-1)!.join()) {
                paths.push(path);
                path = [];
            }
            const reverse = path.length ? last === way.at(-1)!.join()
                : next && (way[0].join() === next[0].join() || way[0].join() === next.at(-1)!.join());
            const points = reverse ? way.toReversed() : way;
            path.push(...points.slice(path.length ? 1 : 0));
        }
        paths.push(path);
    }
    for (const path of paths) {
        if (path.length && path[0].join() === path.at(-1)!.join()) {
            const first = path.findIndex(point => codes.has(point.join()));
            if (first > 0) path.push(...path.slice(1, first + 1));
        }
        let from = "";
        let segment: Position[] = [];
        for (const [x, y] of path) {
            const to = codes.get(`${x},${y}`);
            if (from) {
                const [a, b, distance] = segment.at(-1)!;
                segment.push([x, y, distance + Math.hypot(x - a, y - b)]);
                if (to && from !== to) {
                    const pair = `${from.split(" ").at(to.startsWith("CG") ? -1 : 0)}-${to.split(" ").at(from.startsWith("CG") ? -1 : 0)}`;
                    tracks[pair] ??= segment;
                }
            }
            if (to) {
                from = to;
                segment = [[x, y, 0]];
            }
        }
    }
    return tracks;
}

async function buildMap(bucket: ReturnType<Storage["bucket"]>) {
    for (const rootId of [1152539, 3149676]) {
        let rootElements: OpenStreetMapType[] = [];
        for await (const { elements } of fetchOpenStreetMap([rootId])) rootElements = elements;
        const routeIds = new Set(rootElements
            .filter((element): element is Extract<OpenStreetMapType, { type: "relation" }> => element.type === "relation" && element.id !== rootId)
            .flatMap(relation => {
                if (relation.tags?.type === "route") return [relation.id];
                if (relation.tags?.type !== "route_master") return [];
                return relation.members.filter(member => member.type === "relation").map(member => member.ref);
            }));

        const files = new Map<string, Feature<LineString | Point>[]>();
        for await (const { relation: route, elements } of fetchOpenStreetMap([...routeIds])) {
            const id = route.id;
            if (route.tags?.type !== "route") {
                console.warn(`Skipping non-route OSM relation ${id} in transport network`);
                continue;
            }
            const nodes = new Map(elements.filter(element => element.type === "node").map(node => [node.id, node]));
            const ways = new Map(elements.filter(element => element.type === "way").map(way => [way.id, way.nodes]));
            const tags = route.tags;
            if (!tags?.ref) throw new Error(`Missing ref in OSM relation ${id}`);
            const features = files.get(tags.ref) ?? [];
            for (const member of route.members) {
                if (rootId === 3149676 && member.type === "node") {
                    const node = nodes.get(member.ref);
                    if (!node) throw new Error(`Missing OSM node ${member.ref} in relation ${id}`);
                    if (!member.role?.startsWith("stop") && !["station", "halt"].includes(node.tags?.railway ?? "")) continue;
                    if (features.some(feature => feature.geometry.type === "Point" && feature.properties?.node === node.id)) continue;
                    features.push({
                        type: "Feature",
                        properties: { node: node.id, name: node.tags?.name, "name:en": node.tags?.["name:en"] },
                        geometry: { type: "Point", coordinates: [node.lon, node.lat] }
                    });
                    continue;
                }
                if (member.type !== "way") continue;
                if (rootId === 3149676 && member.role?.startsWith("platform")) continue;
                const way = ways.get(member.ref);
                if (!way) throw new Error(`Missing OSM way ${member.ref} in relation ${id}`);
                const coordinates = way.map(nodeId => {
                    const node = nodes.get(nodeId);
                    if (!node) throw new Error(`Missing OSM node ${nodeId} in relation ${id}`);
                    return [node.lon, node.lat];
                });
                features.push({
                    type: "Feature",
                    properties: rootId === 3149676
                        ? { relation: id, name: tags.name, "name:en": tags["name:en"] }
                        : { direction: tags.direction },
                    geometry: { type: "LineString", coordinates },
                });
            }
            files.set(tags.ref, features);
        }
        await Promise.all([...files].map(([name, features]) => {
            const tracks = rootId === 3149676
                ? buildRailTracks(features, stations.find(group => group.stations.some(s => s.code.startsWith(lines[name])))?.stations ?? [])
                : undefined;
            for (const feature of features) if (feature.geometry.type === "Point") delete feature.properties?.node;
            return bucket.file(`map/${name}.geojson`).save(JSON.stringify({
                type: "FeatureCollection", features, tracks, directionalTracks: tracks ? true : undefined
            }), { gzip: true, metadata: { cacheControl: "no-cache" } });
        }));
    }
}

async function fetchDatamall<T>(endpoint: string) {
    const items: T[] = [];
    for (let skip = 0; ; skip += 500) {
        const url = new URL(endpoint);
        url.searchParams.set("$skip", String(skip));
        const response = await fetch(url, {
            headers: { AccountKey: process.env.DATAMALL_API_KEY! },
        }).catch(error => {
            console.error(`Failed to fetch DataMall ${url.pathname}`, error);
            throw error;
        });
        if (!response.ok) throw new Error(`Failed to fetch DataMall ${url.pathname}: ${response.status}`);
        const data: { value?: T[] } = await response.json();
        if (!Array.isArray(data.value)) throw new Error(`Invalid DataMall response from ${url.pathname}`);
        const { value } = data;
        if (!value.length) return items;
        items.push(...value);
    }
}

async function buildBusRoutes(bucket: ReturnType<Storage["bucket"]>) {
    const [routes, stops, services] = await Promise.all([
        fetchDatamall<BusDatamallType["route"]>(process.env.DATAMALL_BUS_ROUTES_URL!),
        fetchDatamall<BusDatamallType["stop"]>(process.env.DATAMALL_BUS_STOPS_URL!),
        fetchDatamall<BusDatamallType["service"]>(process.env.DATAMALL_BUS_SERVICES_URL!),
    ]);
    const stopsByCode = new Map(stops.map(stop => [stop.BusStopCode, stop]));
    const files = new Map<string, BusRouteType>();
    for (const service of services) {
        if (!/^\d+[A-Za-z]?$/.test(service.ServiceNo)) continue;
        if (!service.OriginCode && !service.DestinationCode &&
            !routes.some(route => route.ServiceNo === service.ServiceNo && route.Direction === service.Direction)) continue;
        const file = files.get(service.ServiceNo) ?? { services: [], stops: [] };
        file.services.push({
            ...service,
            OriginName: stopsByCode.get(service.OriginCode)!.Description,
            DestinationName: stopsByCode.get(service.DestinationCode)!.Description,
        });
        files.set(service.ServiceNo, file);
    }
    const stationsByStop = new Map<string, (typeof nearbyStations)[number][]>();
    for (const station of nearbyStations) {
        const stations = stationsByStop.get(station.BusStopCode) ?? [];
        stations.push(station);
        stationsByStop.set(station.BusStopCode, stations);
    }
    const busRoutes = new Map<string, { name: string; stop: BusStopType }>();
    const altRoutes = new Map<string, Map<string, [number, string]>>();
    for (const route of routes) {
        const [, no, suffix] = /^(\d+)([A-Za-z]?)$/.exec(route.ServiceNo) ?? [];
        if (!no) continue;
        const serviceNo = Number(no);
        const stations = stationsByStop.get(route.BusStopCode) ?? [];
        const stop = stopsByCode.get(route.BusStopCode)!;
        busRoutes.set(`${route.ServiceNo}|${route.Direction}|${route.StopSequence}`, {
            name: route.ServiceNo,
            stop: {
                AltSvcNo: [],
                AltSvcSuffix: [],
                BusStopCode: route.BusStopCode,
                BusStopName: stop.Description,
                Direction: route.Direction,
                Distance: route.Distance,
                Latitude: stop.Latitude,
                Longitude: stop.Longitude,
                Operator: route.Operator,
                RoadName: stop.RoadName.split(/\s+/).map(word => (abbreviations as Record<string, string>)[word] ?? word).join(" "),
                SAT_FirstBus: route.SAT_FirstBus,
                SAT_LastBus: route.SAT_LastBus,
                ServiceNo: serviceNo,
                ServiceSuffix: suffix,
                StnCode: stations.map(s => s.StnCode),
                StnExit: stations.map(s => s.StnExit),
                StnName: stations.map(s => s.StnName),
                StopSequence: route.StopSequence,
                SUN_FirstBus: route.SUN_FirstBus,
                SUN_LastBus: route.SUN_LastBus,
                WD_FirstBus: route.WD_FirstBus,
                WD_LastBus: route.WD_LastBus,
            },
        });
        let alt = altRoutes.get(route.BusStopCode);
        if (!alt) altRoutes.set(route.BusStopCode, alt = new Map());
        alt.set(route.ServiceNo, [serviceNo, suffix]);
    }

    const sortedAltRoutes = new Map([...altRoutes].map(([stopCode, altRoutes]) => [
        stopCode,
        [...altRoutes.values()].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])),
    ]));
    for (const { name, stop: row } of [...busRoutes.values()].sort((a, b) =>
        a.stop.Direction - b.stop.Direction || a.stop.StopSequence - b.stop.StopSequence)) {
        const alt = sortedAltRoutes.get(row.BusStopCode)!;
        row.AltSvcNo = alt.map(a => a[0]);
        row.AltSvcSuffix = alt.map(a => a[1]);
        files.get(name)!.stops.push(row);
    }
    for (const file of files.values()) file.services.sort((a, b) => a.Direction - b.Direction);
    const busStops: BusGeoJsonType = {
        type: "FeatureCollection",
        features: stops.map(stop => ({
            type: "Feature",
            id: stop.BusStopCode,
            properties: {
                code: stop.BusStopCode, name: stop.Description, road: stop.RoadName,
                services: sortedAltRoutes.get(stop.BusStopCode)?.map(([no, suffix]) => `${no}${suffix}`) ?? []
            },
            geometry: { type: "Point", coordinates: [stop.Longitude, stop.Latitude] }
        }))
    };
    const stationIndexes = new Map<string, StationIndexType>();
    const stationPoints = new Map<string, StopIndexType["nearby"][number]["points"]>();
    const rail = await Promise.all(Object.keys(lines).map(async line => {
        const [timetable] = await bucket.file(`train/${line}.json`).download();
        const schedule: TrainScheduleType = JSON.parse(timetable.toString());
        return { line, locations: schedule.locations, exits: schedule.exits ?? {} };
    }));
    for (const { line, locations, exits } of rail) {
        for (const { english: name, code } of stations.flatMap(group => group.stations)) {
            const codes = code.split(" ");
            if (stationLines[codes[0].slice(0, 2)] !== line) continue;
            const coordinates = codes.map(id => locations[id]).find(Boolean);
            if (!stationIndexes.has(name)) {
                stationIndexes.set(name, { name, codes: [], lines: [], coordinates, exits: [], stops: [], stations: [] });
                stationPoints.set(name, []);
            }
            const station = stationIndexes.get(name)!;
            station.codes.push(...codes);
            if (!station.lines.includes(line)) station.lines.push(line);
            for (const stationCode of codes) {
                for (const exit of exits[stationCode] ?? []) {
                    if (!station.exits.some(item => item.code === exit.code)) station.exits.push(exit);
                }
            }
            if (coordinates) {
                station.coordinates ??= coordinates;
                stationPoints.get(name)!.push({ code: codes[0], coordinates });
            }
        }
    }

    const indexes = new Map<string, StopIndexType | StationIndexType>();
    for (const { properties, geometry } of busStops.features) {
        const { code, services } = properties;
        const index: Required<StopIndexType> = {
            ...properties, schedules: {}, coordinates: geometry.coordinates, nearby: [], routes: [], roads: [], stations: []
        };
        for (const row of stationsByStop.get(code) ?? []) {
            const station = stationIndexes.get(row.StnName);
            if (!station) continue;
            const entry = index.nearby.find(item => item.name === station.name && item.code === row.StnCode);
            if (!entry) index.nearby.push({
                code: row.StnCode, name: station.name, exits: [row.StnExit], points: stationPoints.get(station.name)!
            });
            else if (!entry.exits.includes(row.StnExit)) entry.exits.push(row.StnExit);
            const nearby = station.stops.find(item => item.code === code);
            if (!nearby) station.stops.push({ code, name: index.name, coordinates: index.coordinates, exits: [row.StnExit], services });
            else if (!nearby.exits.includes(row.StnExit)) nearby.exits.push(row.StnExit);
        }
        const roads = new Map<string, Set<string>>();
        const destinations = new Map<string, Set<string>>();
        for (const service of services) {
            const route = files.get(service)!;
            const seen = new Set<string>();
            const visits = route.stops.flatMap((stop, i) => {
                if (stop.BusStopCode !== code) return [];
                const direction = route.services.find(item => item.Direction === stop.Direction);
                const { WD_FirstBus, WD_LastBus, SAT_FirstBus, SAT_LastBus, SUN_FirstBus, SUN_LastBus } = stop;
                const timing = {
                    origin: direction?.OriginCode, destination: direction?.DestinationCode,
                    WD_FirstBus, WD_LastBus, SAT_FirstBus, SAT_LastBus, SUN_FirstBus, SUN_LastBus
                };
                const roads = new Set<string>();
                const leg = [];
                for (let j = i + 1; j < route.stops.length; j++) {
                    const next = route.stops[j];
                    if (next.Direction !== stop.Direction) break;
                    leg.push(next.BusStopCode);
                    if (next.BusStopCode === code) break;
                    roads.add(next.RoadName);
                    if (next.BusStopCode === timing.destination) break;
                }
                const key = JSON.stringify([timing, leg]);
                const hidden = !leg.length || seen.has(key);
                seen.add(key);
                return [{ timing, destination: direction?.DestinationName, roads, hidden }];
            });
            const boarding = visits.filter(visit => !visit.hidden);
            index.schedules[service] = visits.map(({ timing, destination, roads, hidden }) => {
                if (hidden) return { ...timing, hidden };
                if (boarding.length < 2) return timing;
                if (destination && boarding.every(other => other.roads === roads || other.destination !== destination))
                    return { ...timing, label: `to ${destination}` };
                const road = [...roads].find(name => boarding.every(other => other.roads === roads || !other.roads.has(name)));
                return { ...timing, label: road && `via ${road}` };
            });
            for (const direction of new Set(route.stops.map(row => row.Direction))) {
                const path = route.stops.filter(row => row.Direction === direction);
                const start = path.findIndex(row => row.BusStopCode === code);
                if (start < 0) continue;
                index.routes.push({
                    service, direction, distance: path[start].Distance, origin: [path[0].Longitude, path[0].Latitude],
                    endpoint: start === path.length - 1 ? "end" : start === 0 ? "start" : undefined
                });
                for (const row of path.slice(start + 1)) {
                    if (!roads.has(row.RoadName)) roads.set(row.RoadName, new Set());
                    roads.get(row.RoadName)!.add(service);
                    for (const name of row.StnName) {
                        if (!destinations.has(name)) destinations.set(name, new Set());
                        destinations.get(name)!.add(service);
                    }
                }
            }
        }
        index.roads = [...roads].sort(([a], [b]) => a.localeCompare(b))
            .map(([name, routes]) => ({ name, services: [...routes] }));
        for (const [name, routes] of [...destinations].sort(([a], [b]) => a.localeCompare(b))) {
            const station = stationIndexes.get(name);
            if (station) index.stations.push({ name, code: station.codes.join(" "), services: [...routes], points: stationPoints.get(name) });
        }
        indexes.set(`stop/${code}.json`, index);
    }
    for (const station of stationIndexes.values()) {
        const destinations = new Map<string, Set<string>>();
        for (const { code } of station.stops) {
            for (const destination of indexes.get(`stop/${code}.json`)!.stations) {
                if (destination.name === station.name) continue;
                if (!destinations.has(destination.name)) destinations.set(destination.name, new Set());
                for (const service of destination.services) destinations.get(destination.name)!.add(service);
            }
        }
        for (const [name, routes] of [...destinations].sort(([a], [b]) => a.localeCompare(b))) {
            const services = [...routes].sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
            station.stations.push({ name, code: stationIndexes.get(name)!.codes.join(" "), services });
        }
        const slug = station.name.toLowerCase().replaceAll(" ", "-");
        indexes.set(`station/${slug}.json`, station);
    }

    await bucket.file("bus.geojson").save(JSON.stringify(busStops), { gzip: true, resumable: false, metadata: { cacheControl: "no-cache" } });
    const uploads = [...files.entries()].map(([name, data]) => [`bus/${name}.json`, data] as const);
    const outputs = [...uploads, ...indexes];
    for (let i = 0; i < outputs.length; i += 10) {
        await Promise.all(outputs.slice(i, i + 10).map(([name, data]) =>
            bucket.file(name).save(JSON.stringify(data), { gzip: true, resumable: false, metadata: { cacheControl: "no-cache" } })));
    }
}

async function buildTrainSchedules(bucket: ReturnType<Storage["bucket"]>) {
    const response = await fetch(process.env.DATAMALL_SCHEDULE_TRAIN_URL!, {
        headers: { AccountKey: process.env.DATAMALL_API_KEY!, accept: "application/json" }
    });
    if (!response.ok) throw new Error("Failed to fetch GTFS schedule link");
    const { value } = await response.json();
    const zip = await fetch(value[0].link);
    if (!zip.ok) throw new Error("Failed to download GTFS schedule");
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    const buildSeconds = (time: string) => time.split(":").reduce((sum, value) => sum * 60 + Number(value), 0);
    function buildRows(file: string) {
        const data = files[file + ".txt"];
        return Readable.from((function* () {
            for (let i = 0; i < data.length; i += 65536)
                yield Buffer.from(data.subarray(i, i + 65536));
        })()).pipe(csv());
    }
    const calendar: TrainScheduleType["calendar"] = {};
    for await (const row of buildRows("calendar")) {
        calendar[row.service_id] = {
            start: row.start_date, end: row.end_date, exceptions: {},
            days: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map(day => row[day] === "1")
        };
    }
    for await (const row of buildRows("calendar_dates")) {
        const service = calendar[row.service_id] ??= { start: "", end: "", days: [], exceptions: {} };
        service.exceptions[row.date] = row.exception_type === "1";
    }
    const schedules: Record<string, TrainScheduleType> = {};
    const stops = new Map<string, { code: string; platform: string; point: Position }>();
    const exits = new Map<string, { code: string; coordinates: Position }[]>();
    for await (const row of buildRows("stops")) {
        if (row.location_type === "2") {
            const station = row.parent_station || row.stop_code;
            const list = exits.get(station) ?? [];
            list.push({ code: row.stop_name, coordinates: [+row.stop_lon, +row.stop_lat] });
            exits.set(station, list);
            continue;
        }
        stops.set(row.stop_id, { code: row.stop_code, platform: row.platform_code, point: [+row.stop_lon, +row.stop_lat] });
    }
    const trips = new Map<string, TrainTripType & { line: string }>();
    const indexes: Record<string, Map<string, number>> = {};
    for await (const row of buildRows("trips")) {
        const line = row.trip_id.split("_")[0];
        if (!Object.hasOwn(lines, line)) continue;
        schedules[line] ??= { calendar, patterns: [], runs: [], locations: {}, exits: {} };
        indexes[line] ??= new Map();
        trips.set(row.trip_id, { line, id: row.trip_id, service: row.service_id, destination: row.trip_headsign, stops: [] });
    }
    for await (const row of buildRows("stop_times")) {
        const entry = trips.get(row.trip_id);
        const stop = stops.get(row.stop_id);
        if (!entry || !stop) continue;
        const schedule = schedules[entry.line];
        schedule.locations[stop.code] = stop.point;
        if (exits.has(stop.code)) schedule.exits![stop.code] = exits.get(stop.code)!;
        entry.stops[+row.stop_sequence] = [stop.code, buildSeconds(row.arrival_time), buildSeconds(row.departure_time), stop.platform];
    }
    for (const { line, id, service, destination, stops } of trips.values()) {
        const offsets = stops.filter(Boolean);
        if (offsets.length < 2) continue;
        const start = offsets[0][1];
        for (const stop of offsets) {
            stop[1] -= start;
            stop[2] -= start;
        }
        const key = JSON.stringify([destination, offsets]);
        const { patterns, runs } = schedules[line];
        if (!indexes[line].has(key)) indexes[line].set(key, patterns.push([destination, offsets]) - 1);
        runs.push([id, service, indexes[line].get(key)!, start]);
    }
    for (const line of Object.keys(lines))
        if (!schedules[line]?.runs.length) throw new Error(`Missing ${line} schedule`);
    const uploads = [];
    for (const [line, schedule] of Object.entries(schedules)) {
        const services = [...new Set(schedule.runs.map(run => run[1]))];
        const end = services.map(id => calendar[id]?.end ?? "").sort().at(-1) ?? "";
        const active = { WD: new Set<string>(), SAT: new Set<string>(), SUN: new Set<string>() };
        for (const date = new Date(Date.now() + 28_800_000); !active.WD.size || !active.SAT.size || !active.SUN.size; date.setUTCDate(date.getUTCDate() + 1)) {
            const day = date.toISOString().slice(0, 10).replaceAll("-", "");
            if (day > end) break;
            const weekday = date.getUTCDay();
            const ids = weekday === 0 ? active.SUN : weekday === 6 ? active.SAT : active.WD;
            if (ids.size) continue;
            for (const id of services) {
                const entry = calendar[id];
                if (entry?.days[weekday] && entry.start !== entry.end && entry.start <= day && day <= entry.end) ids.add(id);
            }
        }
        const types = ["WD", "SAT", "SUN"] as const;
        const rows = new Map<string, {
            code: string;
            timing: NonNullable<TrainScheduleType["timings"]>[string][number];
            ranges: Partial<Record<typeof types[number], [number, number]>>;
        }>();
        for (const [, service, index, base] of schedule.runs) {
            const days = types.filter(type => active[type].has(service));
            if (!days.length) continue;
            const [destination, stops] = schedule.patterns[index];
            for (let i = 0; i < stops.length - 1; i++) {
                const [code, , departure, platform = ""] = stops[i];
                const next = stops[i + 1][0];
                let via: string | undefined;
                if (line === "CCL" && (destination === "Clockwise" || destination === "Anticlockwise")) {
                    const number = Number(code.slice(2));
                    via = destination === "Clockwise"
                        ? headsigns.CCL.findLast(id => Number(id.slice(2)) < number) ?? headsigns.CCL.at(-1)
                        : headsigns.CCL.find(id => Number(id.slice(2)) > number) ?? headsigns.CCL[0];
                } else if (line === "BPLRT") {
                    const service = destination.replace(/^Choa Chu Kang /, "");
                    if (service === "Service A" || service === "Service B")
                        via = /^BP[1-6]$/.test(code) && Number(next.slice(2)) > Number(code.slice(2)) ? headsigns.BPLRT[service] : next;
                } else if ((line === "SKLRT" || line === "PGLRT") && headsigns[line].some(prefix => next.startsWith(prefix))) via = next;
                const key = JSON.stringify([code, platform, destination, via]);
                if (!rows.has(key)) rows.set(key, { code, timing: { platform, destination, via }, ranges: {} });
                const { ranges } = rows.get(key)!;
                const value = base + departure;
                for (const type of days) {
                    const range = ranges[type] ??= [value, value];
                    range[0] = Math.min(range[0], value);
                    range[1] = Math.max(range[1], value);
                }
            }
        }
        schedule.timings = {};
        for (const { code, ranges, timing } of rows.values()) {
            for (const type of types) {
                const range = ranges[type];
                if (range) timing[type] = range.map(value => new Date(value * 1000).toISOString().slice(11, 16).replace(":", "")) as [string, string];
            }
            (schedule.timings[code] ??= []).push(timing);
        }
        uploads.push(bucket.file(`train/${line}.json`).save(JSON.stringify(schedule),
            { gzip: true, resumable: false, metadata: { cacheControl: "no-cache" } }));
    }
    await Promise.all(uploads);
}

async function buildSiteIndex(bucket: ReturnType<Storage["bucket"]>) {
    const [[busData], [pcData], [files]] = await Promise.all([
        bucket.file("bus.geojson").download(),
        bucket.file("bikethrough.geojson").download(),
        bucket.getFiles({ prefix: "bus/" })
    ]);
    const buses: BusGeoJsonType = JSON.parse(busData.toString());
    const connectors: { features: Feature[] } = JSON.parse(pcData.toString());
    const pages = new Map<string, string>();
    for (const [line, prefix] of Object.entries(lines)) {
        const group = stations.find(group => group.stations.some(station => station.code.startsWith(prefix)));
        if (group) pages.set(`/train/${line.toLowerCase()}`, `${line} ${group.line}`);
    }
    const names = new Map<string, Set<string>>();
    for (const group of stations) for (const station of group.stations) {
        if (!names.has(station.english)) names.set(station.english, new Set());
        for (const code of station.code.split(" ")) names.get(station.english)!.add(code);
    }
    for (const [name, codes] of names) pages.set(`/station/${name.toLowerCase().replaceAll(" ", "-")}`, `${[...codes].join(" ")} ${name}`);
    for (const [to, label] of (await Promise.all(files.filter(file => /^bus\/\d+[A-Za-z]?\.json$/.test(file.name))
        .sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })).map(async file => {
            const number = file.name.slice(4, -5);
            const [data] = await file.download();
            const { services }: BusRouteType = JSON.parse(data.toString());
            return services.sort((a, b) => a.Direction - b.Direction).map(route => [
                `/bus/${number}?direction=${route.Direction}`,
                `${number} ${route.OriginName} ${route.LoopDesc ? "↺" : "→"} ${route.LoopDesc || route.DestinationName}`
            ] as const);
        }))).flat()) pages.set(to, label);
    for (const { properties: stop } of buses.features) pages.set(`/stop/${stop.code}`, `${stop.code} ${stop.name}`);
    for (const { properties } of connectors.features) {
        if (typeof properties?.id === "string" && typeof properties.title === "string") pages.set(`/pc/${encodeURIComponent(properties.id)}`, properties.title);
    }
    const index = [...pages].map(([to, label]) => [label, to]);
    await Promise.all([
        bucket.file("index.json").save(JSON.stringify(index), { gzip: true, metadata: { contentType: "application/json", cacheControl: "no-cache" } }),
        bucket.file("sitemap.txt").save([...new Set(["/", "/walk", "/cycle", "/mrt", "/bus", "/lrt", ...pages.keys()].map(path => `https://onestoptransport.sg${path === "/" ? "" : path.split("?")[0]}`))].join("\n") + "\n", { gzip: true, metadata: { contentType: "text/plain", cacheControl: "no-cache" } })
    ]);
}

export async function action({ request }: Route.ActionArgs) {
    const path = new URL(request.url).pathname;
    if (path === "/sitemap.txt" || path === "/index.json") {
        if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
        const response = await fetch(`${storageUrl}${path}`);
        return new Response(request.method === "HEAD" ? null : response.body, {
            status: response.status,
            headers: { "Content-Type": path === "/index.json" ? "application/json" : "text/plain; charset=utf-8", "Cache-Control": "no-cache" }
        });
    }
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const formData = await request.formData();
    if (formData.get("secret") !== process.env.DATACALLER_SECRET) return "Invalid password.";
    const bucket = new Storage().bucket("the-ost-app");
    const update = formData.get("update");
    if (update === "upload-timecodes") {
        const file = formData.get("file");
        if (!(file instanceof File) || !/^\d+[A-Za-z]?_[12]\.json$/.test(file.name)) {
            return "Invalid timecode upload.";
        }
        await bucket.file(`timecodes/${file.name}`).save(Buffer.from(await file.arrayBuffer()), { gzip: true, metadata: { cacheControl: "no-cache" } });
        return `Uploaded ${file.name} to timecodes.`;
    }
    if (update === "sitemap") {
        await buildSiteIndex(bucket);
        return "Updated sitemap.";
    }
    if (update === "hyperlapse") {
        await buildBusHyperlapse(bucket);
        await bucket.file("hyperlapse/updated.json").save(JSON.stringify(new Date().toISOString()), { gzip: true, metadata: { cacheControl: "no-cache" } });
        return "Updated hyperlapse data.";
    }
    if (update === "map") {
        await buildMap(bucket);
        await bucket.file("map/updated.json").save(JSON.stringify(new Date().toISOString()), { gzip: true, metadata: { cacheControl: "no-cache" } });
        return "Updated map data.";
    }
    if (update === "train") {
        await buildTrainSchedules(bucket);
        await bucket.file("train/updated.json").save(JSON.stringify(new Date().toISOString()), { gzip: true, metadata: { cacheControl: "no-cache" } });
        return "Updated train schedules.";
    }
    if (update === "bus") {
        await buildBusRoutes(bucket);
        await bucket.file("bus/updated.json").save(JSON.stringify(new Date().toISOString()), { gzip: true, metadata: { cacheControl: "no-cache" } });
        return "Updated bus data.";
    }
    return "Invalid update type.";
}

export { action as loader };
