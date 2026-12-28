import { buildRailTracks } from "../../lib/rail";
import { getLineGroup } from "../../lib/stations";
import { saveJson, type Bucket } from "../storage";

import type { Feature, LineString, Point } from "geojson";

type OpenStreetMapType = {
    id: number;
    tags?: Record<string, string>;
} & (
    | { type: "node"; lon: number; lat: number }
    | { type: "way"; nodes: number[] }
    | { type: "relation"; members: { type: string; ref: number; role?: string }[] }
);

export async function* fetchOpenStreetMap(ids: number[]) {
    for (const id of ids) {
        const url = `https://api.openstreetmap.org/api/0.6/relation/${id}/full.json`;
        const options = {
            headers: { "User-Agent": "OneStopTransport/1.0" },
        };
        const request = () => fetch(url, options).catch(error => {
            console.error(`Failed to fetch OSM relation ${id}`, error);
            throw error;
        });
        let response = await request();
        if (response.status === 509) {
            console.log(`Retrying OSM relation ${id} in 10 seconds`);
            await new Promise(resolve => setTimeout(resolve, 10000));
            response = await request();
        }
        if (!response.ok) throw new Error(`Failed to download OSM relation ${id}: ${response.status}`);
        const data: { elements: OpenStreetMapType[] } = await response.json();
        const relation = data.elements.find(element => element.type === "relation" && element.id === id);
        if (!relation || relation.type !== "relation") throw new Error(`Missing OSM relation ${id}`);
        console.log(`Read OSM relation ${id}: ${relation.tags?.ref ?? relation.tags?.name ?? "unnamed"} (${data.elements.length} elements)`);
        yield { relation, elements: data.elements };
    }
}

export async function buildMap(bucket: Bucket) {
    for (const rootId of [1152539, 3149676]) {
        let root: OpenStreetMapType[] = [];
        for await (const { elements } of fetchOpenStreetMap([rootId])) root = elements;
        const routes = new Set(root
            .filter((element): element is Extract<OpenStreetMapType, { type: "relation" }> => element.type === "relation" && element.id !== rootId)
            .flatMap(relation => {
                if (relation.tags?.type === "route") return [relation.id];
                if (relation.tags?.type !== "route_master") return [];
                return relation.members.filter(member => member.type === "relation").map(member => member.ref);
            }));

        const files = new Map<string, Feature<LineString | Point>[]>();
        for await (const { relation: route, elements } of fetchOpenStreetMap([...routes])) {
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
                        geometry: { type: "Point", coordinates: [node.lon, node.lat] },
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
                ? buildRailTracks(features, getLineGroup(name)?.stations ?? [])
                : undefined;
            for (const feature of features) if (feature.geometry.type === "Point") delete feature.properties?.node;
            return saveJson(bucket, `map/${name}.geojson`, {
                type: "FeatureCollection",
                features,
                tracks,
                directionalTracks: tracks ? true : undefined,
            });
        }));
    }
}
