import stations from "../assets/stations.json";
import { lines } from "../constants";
import { slugifyStation } from "./format";

import type { TrainStationType } from "../types";

export const stationsBySlug: Record<string, TrainStationType[]> = {};

for (const group of stations) {
    for (const station of group.stations) {
        const slug = slugifyStation(station.english);
        (stationsBySlug[slug] ??= []).push(station);
    }
}

export function getLineGroup(line: string) {
    const prefix = lines[line]?.prefixes[0];
    if (!prefix) return undefined;
    return stations.find(group => group.stations.some(station => station.code.startsWith(prefix)));
}
