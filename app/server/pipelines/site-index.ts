import stations from "../../assets/stations.json";
import { lines } from "../../constants";
import { compareNumeric, slugifyStation } from "../../lib/format";
import { getLineGroup } from "../../lib/stations";
import { saveJson, saveText, type Bucket } from "../storage";

import type { Feature } from "geojson";
import type { BusGeoJsonType, BusRouteType } from "../../types";

export async function buildSiteIndex(bucket: Bucket) {
    const [[busData], [pcData], [files]] = await Promise.all([
        bucket.file("bus.geojson").download(),
        bucket.file("bikethrough.geojson").download(),
        bucket.getFiles({ prefix: "bus/" }),
    ]);
    const buses: BusGeoJsonType = JSON.parse(busData.toString());
    const connectors: { features: Feature[] } = JSON.parse(pcData.toString());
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
    for (const [to, label] of (await Promise.all(files
        .filter(file => /^bus\/\d+[A-Za-z]?\.json$/.test(file.name))
        .sort((a, b) => compareNumeric(a.name, b.name))
        .map(async file => {
            const number = file.name.slice(4, -5);
            const [data] = await file.download();
            const { services }: BusRouteType = JSON.parse(data.toString());
            return services.sort((a, b) => a.Direction - b.Direction).map(route => [
                `/bus/${number}?direction=${route.Direction}`,
                `${number} ${route.OriginName} ${route.LoopDesc ? "↺" : "→"} ${route.LoopDesc || route.DestinationName}`,
            ] as const);
        }))).flat()) pages.set(to, label);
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

    await Promise.all([
        saveJson(bucket, "index.json", index, { contentType: "application/json" }),
        saveText(bucket, "sitemap.txt", sitemap, "text/plain"),
    ]);
}
