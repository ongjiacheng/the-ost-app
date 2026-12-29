import { lines } from "../constants";
import { slugifyStation } from "./format";

import type { Feature, Position } from "geojson";
import type { TrainScheduleType, TrainStationType } from "../types";

export function getLineByPrefix(prefix: string): string | undefined {
    return Object.entries(lines).find(([, { prefixes }]) => prefixes.includes(prefix))?.[0];
}

const headsigns = {
    CCL: ["CC9", "CC10", "CC13", "CC15", "CC17", "CC19", "CC22", "CC29", "CC33", "CC34"],
    BPLRT: { "Service A": "BP13", "Service B": "BP7" },
    SKLRT: ["STC", "SE", "SW"],
    PGLRT: ["PTC", "PE", "PW"],
};

const loops = new Set(["Clockwise", "Anticlockwise"]);

export function buildRailTracks(features: Feature[], stations: TrainStationType[]) {
    const codes = new Map<string, string>();
    const routes = new Map<number, Position[][]>();
    const tracks: Record<string, Position[]> = {};
    const byName = new Map(stations.map(s => [slugifyStation(s.english), s.code]));

    for (const { geometry, properties } of features) {
        if (geometry.type === "Point") {
            const code = byName.get(slugifyStation(properties?.["name:en"] ?? properties?.name ?? ""));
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
            const reverse = path.length
                ? last === way.at(-1)!.join()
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

export function chainTrainRuns(
    runs: TrainScheduleType["runs"],
    patterns: TrainScheduleType["patterns"],
    turnaround = 600,
    dwell = 120
): (number | undefined)[] {
    type Visit = { run: number; arr: number; dep: number; headsign: string; platform: string };
    type Group = { arrs: Visit[]; deps: Visit[] };
    const next: (number | undefined)[] = new Array(runs.length);
    const used = new Set<number>();
    const platforms = new Map<string, Group>();
    const stations = new Map<string, Group>();
    const bucket = (map: Map<string, Group>, key: string) => map.get(key) ?? map.set(key, { arrs: [], deps: [] }).get(key)!;

    for (let r = 0; r < runs.length; r++) {
        const [, service, pattern, base] = runs[r];
        const [headsign, stops] = patterns[pattern];
        for (let i = 0; i < stops.length; i++) {
            const [code, arr, dep, platform = ""] = stops[i];
            const key = `${service}\0${code}\0${platform || (loops.has(headsign) ? `\0${headsign}` : "")}`;
            const visit = { run: i === 0 || i === stops.length - 1 ? r : -1, arr: base + arr, dep: base + dep, headsign, platform };
            if (i === 0) { bucket(platforms, key).deps.push(visit); bucket(stations, `${service}\0${code}`).deps.push(visit); }
            else if (i === stops.length - 1) { bucket(platforms, key).arrs.push(visit); bucket(stations, `${service}\0${code}`).arrs.push(visit); }
            else if (platform || loops.has(headsign)) bucket(platforms, key).arrs.push(visit);
        }
    }

    const match = (arrs: Visit[], deps: Visit[], bounded: boolean, cross: boolean) => {
        if (!arrs.length || !deps.length) return;
        arrs.sort((a, b) => a.arr - b.arr || a.dep - b.dep);
        deps.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
        let cursor = 0;
        for (let i = 0; i < arrs.length; i++) {
            const a = arrs[i];
            if (a.run < 0 || next[a.run] !== undefined) continue;
            const ceiling = bounded && i + 1 < arrs.length ? arrs[i + 1].arr : Infinity;
            while (cursor < deps.length && deps[cursor].dep < a.arr) cursor++;
            let best: Visit | undefined;
            for (let j = cursor; j < deps.length && deps[j].dep < ceiling; j++) {
                const d = deps[j];
                if (used.has(d.run) || d.run === a.run || d.arr < a.arr) continue;
                if (cross && a.platform && d.platform && a.platform === d.platform) continue;
                const same = loops.has(a.headsign) && a.headsign === d.headsign;
                if (same) { if (!cross && d.dep - a.arr <= dwell) { best = d; break; } continue; }
                if (!best && d.dep > a.arr && d.dep - a.arr <= turnaround) { best = d; if (cross) break; }
            }
            if (best) { next[a.run] = best.run; used.add(best.run); }
        }
    };

    for (const [key, { arrs, deps }] of platforms) match(arrs, deps, !key.endsWith("\0"), false);
    for (const { arrs, deps } of stations.values()) match(arrs, deps, false, true);
    return next;
}

export function getChainDestination(
    line: string,
    index: number,
    station: string,
    runs: TrainScheduleType["runs"],
    patterns: TrainScheduleType["patterns"],
    stations?: TrainStationType[],
    linked = true
): string {
    const [destination, offsets] = patterns[runs[index][2]];
    if (!linked || line !== "CCL" || (destination !== "Clockwise" && destination !== "Anticlockwise")) {
        return destination;
    }
    const seen = new Set([index]);
    let current = index;
    let end = offsets.at(-1)![0];
    while (runs[current][4] !== undefined) {
        const next = runs[current][4]!;
        if (seen.has(next)) return destination;
        const [dest, stops] = patterns[runs[next][2]];
        if (dest !== destination) break;
        seen.add(next);
        for (let i = 1; i < stops.length; i++) {
            if (stops[i][0] === station) return destination;
        }
        end = stops.at(-1)![0];
        current = next;
    }
    return stations?.find(s => s.code.split(" ").includes(end))?.english ?? destination;
}

export function getTrainVia(
    line: string,
    code: string,
    next: string,
    destination: string
): string | undefined {
    if (line === "CCL" && (destination === "Clockwise" || destination === "Anticlockwise")) {
        const number = Number(code.slice(2));
        return destination === "Clockwise"
            ? headsigns.CCL.findLast(id => Number(id.slice(2)) < number) ?? headsigns.CCL.at(-1)
            : headsigns.CCL.find(id => Number(id.slice(2)) > number) ?? headsigns.CCL[0];
    }
    if (line === "BPLRT") {
        const service = destination.replace(/^Choa Chu Kang /, "");
        if (service === "Service A" || service === "Service B") {
            return /^BP[1-6]$/.test(code) && Number(next.slice(2)) > Number(code.slice(2))
                ? headsigns.BPLRT[service]
                : next;
        }
    }
    if ((line === "SKLRT" || line === "PGLRT") && headsigns[line].some(prefix => next.startsWith(prefix))) {
        return next;
    }
    return undefined;
}

export function formatTrainDestination(
    destination: string,
    endCode: string,
    groupStations?: TrainStationType[]
): string {
    if (destination === "Anticlockwise") return `↺ ${destination}`;
    if (destination === "Clockwise") return `↻ ${destination}`;
    if (groupStations?.some(s => s.english === destination && s.code.split(" ").includes(endCode))) {
        return `${endCode} ${destination}`;
    }
    return destination;
}

export function interpolateTrain(
    stops: readonly (readonly [string, number, number, ...unknown[]])[],
    tracks: Record<string, Position[]>,
    time: number
): { coordinates: [number, number]; bearing: number; departure: number; arrival: number } | null {
    if (time < stops[0][1] || time >= stops.at(-1)![1]) return null;
    const i = stops.findIndex(stop => stop[1] > time);
    if (i < 1) return null;
    const [[from, , departure], [to, arrival]] = [stops[i - 1], stops[i]];
    const track = tracks[`${from}-${to}`];
    if (!track?.length) return null;
    const duration = arrival - departure;
    const elapsed = Math.max(0, time - departure);
    const total = track.at(-1)![2];
    const ramp = duration / 2 - Math.sqrt(Math.max(0, duration ** 2 / 4 - total * 111200));
    const distance = elapsed === 0 ? 0 : total / (duration - ramp) * (
        elapsed < ramp ? elapsed ** 2 / (2 * ramp) :
        elapsed > duration - ramp ? duration - ramp - (duration - elapsed) ** 2 / (2 * ramp) :
        elapsed - ramp / 2
    );
    const end = track.findIndex(point => point[2] > distance);
    if (end < 1) return null;
    const [[x, y, d], [u, v, length]] = [track[end - 1], track[end]];
    const t = (distance - d) / (length - d);
    return {
        coordinates: [x + t * (u - x), y + t * (v - y)],
        bearing: Math.atan2((u - x) * Math.cos(y * Math.PI / 180), v - y) * 180 / Math.PI,
        departure, arrival,
    };
}
