import { Readable } from "node:stream";

import { Storage } from "@google-cloud/storage";
import csv from "csv-parser";
import { unzipSync } from "fflate";

import abbreviations from "../assets/abbreviations.json";
import nearbyStations from "../assets/nearby_stations.json";
import stations from "../assets/stations.json";

import { crowdLines, lines, stationLines } from "../constants";

import type { Feature, FeatureCollection, LineString, Point, Position } from "geojson";
import type { TrainCrowdForecast, BusDatamallType, BusGeoJsonType, BusRouteType, BusStopType, StationIndex, StopIndex, HyperlapseType, OpenStreetMapType, TrainScheduleType, TrainStationType, TrainTripType, YouTubeType } from "../types";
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
        bucket.file(`hyperlapse/${serviceNo}.json`).save(JSON.stringify(data), { metadata: { cacheControl: "no-cache" } })));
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
            }), { metadata: { cacheControl: "no-cache" } });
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
    const stationIndexes = new Map<string, StationIndex>();
    const stationPoints = new Map<string, StopIndex["nearby"][number]["points"]>();
    const rail = await Promise.all(Object.keys(lines).map(async line => {
        const [[geometry], [timetable]] = await Promise.all([
            bucket.file(`map/${line}.geojson`).download(),
            bucket.file(`train/${line}.json`).download()
        ]);
        const map: FeatureCollection = JSON.parse(geometry.toString());
        const schedule: TrainScheduleType = JSON.parse(timetable.toString());
        return { line, features: map.features, locations: schedule.locations };
    }));
    for (const { line, features, locations } of rail) {
        const points = new Map<string, Position[]>();
        for (const { properties, geometry } of features) {
            if (geometry.type !== "Point") continue;
            const name = properties?.["name:en"] ?? properties?.name ?? "";
            const key = name.replace(/ (?:\([A-Z]+\d+\)|- .*Loop.*)$/, "").toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "");
            if (!points.has(key)) points.set(key, []);
            points.get(key)!.push(geometry.coordinates);
        }
        for (const { english: name, code } of stations.flatMap(group => group.stations)) {
            const codes = code.split(" ");
            if (stationLines[codes[0].slice(0, 2)] !== line) continue;
            const positions = points.get(name.toLowerCase().replaceAll(" ", "-")) ?? [];
            const coordinates = positions[0] ?? locations[codes[0]];
            if (!coordinates) throw new Error(`Missing coordinates for ${name}`);
            if (!stationIndexes.has(name)) {
                stationIndexes.set(name, { name, codes: [], lines: [], coordinates, exits: [], stops: [], stations: [] });
                stationPoints.set(name, []);
            }
            const station = stationIndexes.get(name)!;
            station.codes.push(...codes);
            if (!station.lines.includes(line)) station.lines.push(line);
            for (const point of positions.length ? positions : [coordinates]) {
                stationPoints.get(name)!.push({ code: codes[0], coordinates: point });
            }
        }
    }

    const download = await fetch("https://api-open.data.gov.sg/v1/public/api/datasets/d_b39d3a0871985372d7e1637193335da5/poll-download");
    if (!download.ok) throw new Error("Failed to request LTA station exits");
    const { data } = await download.json();
    const exitMap = await fetch(data.url);
    if (!exitMap.ok) throw new Error("Failed to download LTA station exits");
    const exits: FeatureCollection<Point, { STATION_NA: string; EXIT_CODE: string }> = await exitMap.json();
    const byStation = new Map<string, StationIndex>();
    for (const station of stationIndexes.values()) {
        byStation.set(station.name.toUpperCase(), station);
        for (const code of station.codes) byStation.set(code, station);
    }
    for (const { properties, geometry } of exits.features) {
        const key = properties.STATION_NA.replace(/ (MRT|LRT) STATION$/, "").split(" / ")[0];
        byStation.get(key)?.exits.push({ code: properties.EXIT_CODE.replace(/^Exit /, ""), coordinates: geometry.coordinates });
    }

    const indexes = new Map<string, StopIndex | StationIndex>();
    for (const { properties, geometry } of busStops.features) {
        const { code, services } = properties;
        const index: StopIndex = {
            ...properties, coordinates: geometry.coordinates, nearby: [], routes: [], roads: [], stations: []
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
            if (station) index.stations.push({ name, code: station.codes.join(" "), services: [...routes] });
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

    await bucket.file("bus.geojson").save(JSON.stringify(busStops), { resumable: false, metadata: { cacheControl: "no-cache" } });
    const uploads = [...files.entries()].map(([name, data]) => [`bus/${name}.json`, data] as const);
    const outputs = [...uploads, ...indexes];
    for (let i = 0; i < outputs.length; i += 10) {
        await Promise.all(outputs.slice(i, i + 10).map(([name, data]) =>
            bucket.file(name).save(JSON.stringify(data), { resumable: false, metadata: { cacheControl: "no-cache" } })));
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
    for await (const row of buildRows("stops")) {
        stops.set(row.stop_id, { code: row.stop_code, platform: row.platform_code, point: [+row.stop_lon, +row.stop_lat] });
    }
    const trips = new Map<string, { trip: TrainTripType; schedule: TrainScheduleType }>();
    for await (const row of buildRows("trips")) {
        const line = row.trip_id.split("_")[0];
        if (!Object.hasOwn(lines, line)) continue;
        const schedule = schedules[line] ??= { calendar, trips: [], locations: {} };
        const trip: TrainTripType = { id: row.trip_id, service: row.service_id, destination: row.trip_headsign, stops: [] };
        trips.set(trip.id, { trip, schedule });
        schedule.trips.push(trip);
    }
    for await (const row of buildRows("stop_times")) {
        const entry = trips.get(row.trip_id);
        const stop = stops.get(row.stop_id);
        if (!entry || !stop) continue;
        entry.schedule.locations[stop.code] = stop.point;
        entry.trip.stops[+row.stop_sequence] = [stop.code, buildSeconds(row.arrival_time), buildSeconds(row.departure_time), stop.platform];
    }
    for (const line of Object.keys(lines)) {
        const schedule = schedules[line];
        if (!schedule?.trips.length) throw new Error(`Missing ${line} schedule`);
        for (const trip of schedule.trips) trip.stops = trip.stops.filter(Boolean);
        schedule.trips = schedule.trips.filter(trip => trip.stops.length > 1);
    }
    await Promise.all(Object.entries(schedules).map(([line, schedule]) =>
        bucket.file(`train/${line}.json`).save(JSON.stringify(schedule), { resumable: false, metadata: { cacheControl: "no-cache" } })));
}

export async function buildCrowdForecast(bucket: ReturnType<Storage["bucket"]>, manual = false) {
    const file = bucket.file("crowd.json");
    const now = Date.now();
    const date = new Date(now + 28_800_000).toISOString().slice(0, 10);
    const midnight = Date.parse(`${date}T00:00:00+08:00`);
    const options = { resumable: false, metadata: { contentType: "application/json", cacheControl: "no-cache" } };
    const [info] = await file.getMetadata().catch(error => {
        if (error.code !== 404) throw error;
        return [null];
    });
    const cached: TrainCrowdForecast | null = info ? JSON.parse((await file.download())[0].toString()) : null;
    const forecast: TrainCrowdForecast = cached?.date === date ? cached : {
        date, updated: null, retryAfter: 0, unavailable: [], missing: [...new Set(Object.values(crowdLines).flat())], stations: {}
    };
    if (forecast.retryAfter > now) return forecast;
    if (manual) forecast.missing.push(...forecast.unavailable.splice(0));
    if (!forecast.missing.length) return forecast;

    forecast.retryAfter = now + 300_000;
    try {
        await file.save(JSON.stringify(forecast), {
            ...options, preconditionOpts: { ifGenerationMatch: info?.generation ?? 0 }
        });
    } catch (error) {
        if ((error as { code: number }).code !== 412) throw error;
        return JSON.parse((await file.download())[0].toString()) as TrainCrowdForecast;
    }

    const pending = new Set(forecast.missing);
    for (const [index, line] of forecast.missing.entries()) {
        if (index) await new Promise(resolve => setTimeout(resolve, 1100));
        try {
            const response = await fetch(`https://datamall2.mytransport.sg/ltaodataservice/PCDForecast?TrainLine=${line}`, {
                headers: { AccountKey: process.env.DATAMALL_API_KEY!, accept: "application/json" },
                signal: AbortSignal.timeout(8000)
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);
            const { value } = await response.json();
            const stations = value.find((day: { Date: string }) => day.Date.startsWith(date))?.Stations;
            if (!stations?.length) {
                if (value.length && value.every((day: { Date: string }) => Date.parse(day.Date) < midnight - 86_400_000)) {
                    forecast.unavailable.push(line);
                    pending.delete(line);
                }
                continue;
            }
            for (const { Station, Interval } of stations) for (const { Start, CrowdLevel } of Interval) {
                const slot = (Date.parse(Start) - midnight) / 1_800_000;
                if (!Number.isInteger(slot) || slot < 0 || slot >= 48 || !["l", "m", "h", "NA"].includes(CrowdLevel)) continue;
                const levels = forecast.stations[Station] ??= Array(48).fill("NA");
                if (CrowdLevel !== "NA") levels[slot] = CrowdLevel;
                if (pending.delete(line)) forecast.updated = new Date().toISOString();
            }
        } catch (error) {
            console.error(`Crowd forecast unavailable for ${line}`, error);
        }
    }
    forecast.missing = [...pending];
    if (!pending.size) forecast.retryAfter = 0;
    await file.save(JSON.stringify(forecast), options);
    return forecast;
}

export async function action({ request }: Route.ActionArgs) {
    const formData = await request.formData();
    if (formData.get("secret") !== process.env.DATACALLER_SECRET) return "Invalid password.";
    const bucket = new Storage().bucket("the-ost-app");
    const update = formData.get("update");
    if (update === "upload-timecodes") {
        const file = formData.get("file");
        if (!(file instanceof File) || !/^\d+[A-Za-z]?_[12]\.json$/.test(file.name)) {
            return "Invalid timecode upload.";
        }
        await bucket.file(`timecodes/${file.name}`).save(Buffer.from(await file.arrayBuffer()), { metadata: { cacheControl: "no-cache" } });
        return `Uploaded ${file.name} to timecodes.`;
    }
    if (update === "hyperlapse") {
        await buildBusHyperlapse(bucket);
        await bucket.file("hyperlapse/updated.json").save(JSON.stringify(new Date().toISOString()), { metadata: { cacheControl: "no-cache" } });
        return "Updated hyperlapse data.";
    }
    if (update === "map") {
        await buildMap(bucket);
        await bucket.file("map/updated.json").save(JSON.stringify(new Date().toISOString()), { metadata: { cacheControl: "no-cache" } });
        return "Updated map data.";
    }
    if (update === "crowd") {
        const { date, missing, unavailable } = await buildCrowdForecast(bucket, true);
        if (!missing.length && unavailable.length) return `Forecast ready for ${date}. No current data for ${unavailable.join(", ")}.`;
        return missing.length ? `Forecast pending for ${missing.join(", ")}. Retry in five minutes.` : `Crowd forecast ready for ${date}.`;
    }
    if (update === "train") {
        await buildTrainSchedules(bucket);
        await bucket.file("train/updated.json").save(JSON.stringify(new Date().toISOString()), { metadata: { cacheControl: "no-cache" } });
        return "Updated train schedules.";
    }
    if (update === "bus") {
        await buildBusRoutes(bucket);
        await bucket.file("bus/updated.json").save(JSON.stringify(new Date().toISOString()), { metadata: { cacheControl: "no-cache" } });
        return "Updated bus data.";
    }
    return "Invalid update type.";
}
