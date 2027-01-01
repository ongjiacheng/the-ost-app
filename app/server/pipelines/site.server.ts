import type { Feature, Position } from "geojson";
import { formatBusRoute } from "../../lib/bus/catalog";
import { compareNumeric } from "../../lib/format";
import { pcHref } from "../../lib/pc/catalog";
import { getTrainLine, stationCodes, trainLines, trainStations } from "../../lib/train/catalog";
import { nodeHref, serviceHref } from "../../lib/transport";
import { saveJson, saveText, type Bucket } from "../storage.server";
import type { BusGeoJson, BusRoute } from "../../lib/bus/types";
import type { SearchEntry } from "../../lib/search";
import type { TrainSchedule } from "../../lib/train/types";

export async function buildSiteIndex(bucket: Bucket, emit?: (message: string) => void) {
    const lines = Object.keys(trainLines), total = lines.length + 3;
    let loaded = 0;
    emit?.(`Downloading (0/${total})...`);
    const track = <T,>(promise: Promise<T>) => promise.then(result => { emit?.(`Downloading (${++loaded}/${total})...`); return result; });
    const [[bus], [pc], [summary], ...timetables] = await Promise.all([
        track(bucket.file("bus.geojson").download()),
        track(bucket.file("bikethrough.geojson").download()),
        track(bucket.file("bus/services.json").download()),
        ...lines.map(line => track(bucket.file(`train/${line}.json`).download())),
    ]);
    const buses: BusGeoJson = JSON.parse(bus.toString());
    const pcs: { features: Feature[] } = JSON.parse(pc.toString());
    const services: Record<string, BusRoute["services"]> = JSON.parse(summary.toString());
    const locations: Record<string, Position> = {};
    for (const [raw] of timetables) Object.assign(locations, (JSON.parse(raw.toString()) as TrainSchedule).locations);
    const round = ([x, y]: Position): [number, number] => [Math.round(x * 1e5) / 1e5, Math.round(y * 1e5) / 1e5];
    const pages = new Map<string, string>(), points = new Map<string, [number, number] | [number, number][]>();
    for (const line of lines) {
        const group = getTrainLine(line);
        if (group) pages.set(serviceHref({ mode: "train", code: line }), `${line} ${group.line}`);
    }
    for (const rows of trainStations.values()) {
        const name = rows[0].english, codes = stationCodes(rows);
        const to = nodeHref("station", name), coords = codes.map(code => locations[code]).filter(Boolean);
        pages.set(to, `${codes.join(" ")} ${name}`);
        if (coords.length) {
            points.set(to, round([
                coords.reduce((sum, [x]) => sum + x, 0) / coords.length,
                coords.reduce((sum, [, y]) => sum + y, 0) / coords.length,
            ]));
        }
    }
    for (const [number, routes] of Object.entries(services).sort(([a], [b]) => compareNumeric(a, b))) {
        for (const route of routes.sort((a, b) => a.Direction - b.Direction)) {
            pages.set(
                `${serviceHref({ mode: "bus", code: number })}?direction=${route.Direction}`,
                `${number} ${formatBusRoute(route)}`
            );
        }
    }
    for (const { geometry, properties: stop } of buses.features) {
        const to = nodeHref("stop", stop.code);
        pages.set(to, `${stop.code} ${stop.name}`);
        points.set(to, round(geometry.coordinates));
    }
    for (const { geometry, properties } of pcs.features) {
        if (typeof properties?.id !== "string" || typeof properties.title !== "string") continue;
        const to = pcHref(properties.id);
        pages.set(to, properties.title);
        const tracks = geometry.type === "LineString" ? [geometry.coordinates] : geometry.type === "MultiLineString" ? geometry.coordinates : [];
        const samples = (points.get(to) as [number, number][] | undefined) ?? [];
        for (const path of tracks) {
            for (let i = 0; i < path.length; i++) {
                const point = round(path[i]);
                if (i === 0 || i === path.length - 1 || !samples.some(([x, y]) => Math.hypot(x - point[0], y - point[1]) < 0.0045)) {
                    samples.push(point);
                }
            }
        }
        if (samples.length) points.set(to, samples);
    }
    const index: SearchEntry[] = [...pages].map(([to, label]) => points.has(to) ? [label, to, points.get(to)!] : [label, to]);
    const sitemap = [...new Set(["/", "/walk", "/cycle", "/mrt", "/bus", "/lrt", ...pages.keys()]
        .map(path => `https://onestoptransport.sg${path === "/" ? "" : path.split("?")[0]}`))].join("\n") + "\n";

    let saved = 0;
    emit?.("Uploading (0/2)...");
    const upload = <T,>(promise: Promise<T>) => promise.then(result => { emit?.(`Uploading (${++saved}/2)...`); return result; });
    await Promise.all([
        upload(saveJson(bucket, "index.json", index, { contentType: "application/json" })),
        upload(saveText(bucket, "sitemap.txt", sitemap, "text/plain")),
    ]);
}
