import stations from "../../assets/stations.json";
import { lines } from "../../constants";
import { compareNumeric, slugifyStation } from "../../lib/format";
import { getLineGroup } from "../../lib/stations";
import { saveJson, saveText, type Bucket } from "../storage";

import type { Feature } from "geojson";
import type { BusGeoJsonType, BusRouteType } from "../../types";

export async function buildSiteIndex(bucket: Bucket, emit?: (message: string) => void) {
    let loaded = 0;
    emit?.("Downloading (0/3)...");
    const track = <T,>(promise: Promise<T>) => promise.then(result => {
        emit?.(`Downloading (${++loaded}/3)...`);
        return result;
    });
    const [[bus], [pc], [summary]] = await Promise.all([
        track(bucket.file("bus.geojson").download()),
        track(bucket.file("bikethrough.geojson").download()),
        track(bucket.file("bus/services.json").download()),
    ]);
    const buses: BusGeoJsonType = JSON.parse(bus.toString());
    const connectors: { features: Feature[] } = JSON.parse(pc.toString());
    const services: Record<string, BusRouteType["services"]> = JSON.parse(summary.toString());
    const pages = new Map<string, string>();
    for (const line of Object.keys(lines)) {
        const group = getLineGroup(line);
        if (group) pages.set(`/train/${line.toLowerCase()}`, `${line} ${group.line}`);
    }
    const names = new Map<string, Set<string>>();
    for (const group of stations) {
        for (const station of group.stations) {
            if (!names.has(station.english)) names.set(station.english, new Set());
            for (const code of station.code.split(" ")) names.get(station.english)!.add(code);
        }
    }
    for (const [name, codes] of names) {
        pages.set(`/station/${slugifyStation(name)}`, `${[...codes].join(" ")} ${name}`);
    }
    for (const [number, routes] of Object.entries(services).sort(([a], [b]) => compareNumeric(a, b))) {
        for (const route of routes.sort((a, b) => a.Direction - b.Direction)) {
            pages.set(
                `/bus/${number}?direction=${route.Direction}`,
                `${number} ${route.OriginName} ${route.LoopDesc ? "↺" : "→"} ${route.LoopDesc || route.DestinationName}`
            );
        }
    }
    for (const { properties: stop } of buses.features) {
        pages.set(`/stop/${stop.code}`, `${stop.code} ${stop.name}`);
    }
    for (const { properties } of connectors.features) {
        if (typeof properties?.id === "string" && typeof properties.title === "string") {
            pages.set(`/pc/${encodeURIComponent(properties.id)}`, properties.title);
        }
    }
    const index = [...pages].map(([to, label]) => [label, to]);
    const sitemap = [...new Set(["/", "/walk", "/cycle", "/mrt", "/bus", "/lrt", ...pages.keys()]
        .map(path => `https://onestoptransport.sg${path === "/" ? "" : path.split("?")[0]}`))].join("\n") + "\n";

    let saved = 0;
    emit?.("Uploading (0/2)...");
    const upload = <T,>(promise: Promise<T>) => promise.then(result => {
        emit?.(`Uploading (${++saved}/2)...`);
        return result;
    });
    await Promise.all([
        upload(saveJson(bucket, "index.json", index, { contentType: "application/json" })),
        upload(saveText(bucket, "sitemap.txt", sitemap, "text/plain")),
    ]);
}
