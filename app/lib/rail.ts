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
    blocks: (string | undefined)[],
    turnaround = 900
): (number | undefined)[] {
    const next: (number | undefined)[] = new Array(runs.length);
    const prev: (number | undefined)[] = new Array(runs.length);
    const meta = runs.map(([, service, pattern, base]) => {
        const [, offsets] = patterns[pattern];
        const [first, start, , origin = ""] = offsets[0];
        const [last, end, , target = ""] = offsets.at(-1)!;
        return {
            service,
            first,
            origin,
            last,
            target,
            start: base + start,
            end: base + end,
        };
    });

    const grouped = new Map<string, number[]>();
    for (let i = 0; i < runs.length; i++) {
        if (!blocks[i]) continue;
        const key = `${meta[i].service}\0${blocks[i]}`;
        const list = grouped.get(key) ?? [];
        list.push(i);
        grouped.set(key, list);
    }
    for (const list of grouped.values()) {
        list.sort((a, b) => meta[a].start - meta[b].start || meta[a].end - meta[b].end);
        for (let i = 1; i < list.length; i++) {
            const [a, b] = [list[i - 1], list[i]];
            if (meta[a].last === meta[b].first && meta[b].start >= meta[a].end) {
                next[a] = b;
                prev[b] = a;
            }
        }
    }

    const match = (by: (m: typeof meta[number], end: boolean) => string) => {
        const arrivals = new Map<string, number[]>();
        const departures = new Map<string, number[]>();
        for (let i = 0; i < runs.length; i++) {
            if (next[i] === undefined) {
                const key = by(meta[i], true);
                const list = arrivals.get(key) ?? [];
                list.push(i);
                arrivals.set(key, list);
            }
            if (prev[i] === undefined) {
                const key = by(meta[i], false);
                const list = departures.get(key) ?? [];
                list.push(i);
                departures.set(key, list);
            }
        }
        for (const [key, arrs] of arrivals) {
            const deps = departures.get(key);
            if (!deps) continue;
            arrs.sort((a, b) => meta[a].end - meta[b].end);
            deps.sort((a, b) => meta[a].start - meta[b].start);
            let d = 0;
            for (const a of arrs) {
                while (d < deps.length && (prev[deps[d]] !== undefined || deps[d] === a || meta[deps[d]].start < meta[a].end)) d++;
                if (d < deps.length && meta[deps[d]].start - meta[a].end <= turnaround) {
                    next[a] = deps[d];
                    prev[deps[d]] = a;
                    d++;
                }
            }
        }
    };

    match((m, end) => `${m.service}\0${end ? m.last : m.first}\0${end ? m.target : m.origin}`);
    match((m, end) => `${m.service}\0${end ? m.last : m.first}`);

    return next;
}

export function getPrevRuns(runs: TrainScheduleType["runs"]): (number | undefined)[] {
    const prev: (number | undefined)[] = [];
    for (let i = 0; i < runs.length; i++) {
        if (runs[i][4] !== undefined) prev[runs[i][4]!] = i;
    }
    return prev;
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
        departure,
        arrival,
    };
}
