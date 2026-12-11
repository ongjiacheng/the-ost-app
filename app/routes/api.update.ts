import { Storage } from "@google-cloud/storage";
import type { Feature, FeatureCollection, LineString, Point } from "geojson";
import nearbyStations from "../assets/nearby_stations.json";
import abbreviations from "../assets/abbreviations.json";
import type { BusRouteType, BusStopType, DatamallBusRouteType, DatamallBusServiceType, DatamallBusStopType, HyperlapseType, OpenStreetMapType, YouTubeType } from "../types";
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
        bucket.file(`hyperlapse/${serviceNo}.json`).save(JSON.stringify(data))));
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
                        properties: { relation: id, ...node.tags, node: node.id },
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
                    properties: { relation: id, ...tags },
                    geometry: { type: "LineString", coordinates },
                });
            }
            files.set(tags.ref, features);
        }
        await Promise.all([...files].map(([name, features]) =>
            bucket.file(`map/${name}.geojson`).save(JSON.stringify({ type: "FeatureCollection", features }))));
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
        fetchDatamall<DatamallBusRouteType>(process.env.DATAMALL_BUS_ROUTES_URL!),
        fetchDatamall<DatamallBusStopType>(process.env.DATAMALL_BUS_STOPS_URL!),
        fetchDatamall<DatamallBusServiceType>(process.env.DATAMALL_BUS_SERVICES_URL!),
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
    const busStops: FeatureCollection<Point, { code: string; name: string }> = {
        type: "FeatureCollection",
        features: stops.map(stop => ({
            type: "Feature",
            id: stop.BusStopCode,
            properties: { code: stop.BusStopCode, name: stop.Description },
            geometry: { type: "Point", coordinates: [stop.Longitude, stop.Latitude] }
        }))
    };
    await bucket.file("bus.geojson").save(JSON.stringify(busStops), { resumable: false });
    const uploads = [...files];
    for (let i = 0; i < uploads.length; i += 10) {
        await Promise.all(uploads.slice(i, i + 10).map(([name, data]) =>
            bucket.file(`bus/${name}.json`).save(JSON.stringify(data), { resumable: false })));
    }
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
        await bucket.file(`timecodes/${file.name}`).save(Buffer.from(await file.arrayBuffer()));
        return `Uploaded ${file.name} to timecodes.`;
    }
    if (update === "hyperlapse") {
        await buildBusHyperlapse(bucket);
        await bucket.file("hyperlapse/updated.json").save(JSON.stringify(new Date().toISOString()));
        return "Updated hyperlapse data.";
    }
    if (update === "map") {
        await buildMap(bucket);
        await bucket.file("map/updated.json").save(JSON.stringify(new Date().toISOString()));
        return "Updated map data.";
    }
    if (update === "bus") {
        await buildBusRoutes(bucket);
        await bucket.file("bus/updated.json").save(JSON.stringify(new Date().toISOString()));
        return "Updated bus data.";
    }
    return "Invalid update type.";
}
