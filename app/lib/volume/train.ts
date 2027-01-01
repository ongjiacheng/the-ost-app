import type { FeatureCollection, Position } from "geojson";
import { getTrainLine, trainLines } from "../train/catalog";
import { finalizeVolumes, getVolumeCount, toPercent, trimVolumeHours } from "./counts";
import type { Flow } from "../transport";
import type { TrainNodeInput, TrainQuery, VolumeArc, VolumeData, VolumeFilter, VolumeMap, VolumeNode, VolumeSegment } from "./types";

export function groupTrainVolumes(data: VolumeData, from: string, to: string): VolumeData {
    if (from !== "ALL" && to !== "ALL") return data;
    const names = new Map<string, string[]>(), codes = new Map<string, string[]>();
    for (const id of Object.keys(trainLines)) {
        for (const station of getTrainLine(id)?.stations ?? []) {
            const list = names.get(station.english) ?? names.set(station.english, []).get(station.english)!;
            if (!list.includes(id)) list.push(id);
        }
    }
    for (const id of Object.keys(trainLines)) {
        for (const station of getTrainLine(id)?.stations ?? []) {
            const list = names.get(station.english)!;
            for (const code of station.code.split(" ")) codes.set(code, list);
        }
    }
    const raw: Record<string, Record<string, [number[], number[]]>> = {};
    const add = (o: string, d: string, pair: [number[], number[]], weight: number) => {
        const acc = (raw[o] ??= {})[d] ??= [Array(24).fill(0), Array(24).fill(0)];
        for (const k of [0, 1] as const) {
            const list = pair[k];
            for (let i = 1; i < list.length; i++) acc[k][list[0] + i - 1] += list[i] * weight;
        }
    };
    for (const [o, dests] of Object.entries(data)) {
        for (const [d, pair] of Object.entries(dests)) {
            if (o === d) continue;
            if (from === "ALL" && to === "ALL") {
                const lo = codes.get(o) ?? [], ld = codes.get(d) ?? [];
                if (!lo.length || !ld.length) continue;
                const shared = lo.filter(id => ld.includes(id));
                if (shared.length) for (const id of shared) add(id, id, pair, 1 / shared.length);
                else for (const a of lo) for (const b of ld) add(a, b, pair, 1 / (lo.length * ld.length));
            } else if (from === "ALL") {
                const lo = codes.get(o) ?? [], targets = lo.includes(to) ? [to] : lo;
                for (const id of targets) add(id, d, pair, 1 / targets.length);
            } else {
                const ld = codes.get(d) ?? [], targets = ld.includes(from) ? [from] : ld;
                for (const id of targets) add(o, id, pair, 1 / targets.length);
            }
        }
    }
    const out: VolumeData = {};
    for (const [o, dests] of Object.entries(raw)) {
        out[o] = {};
        for (const [d, pair] of Object.entries(dests)) out[o][d] = [trimVolumeHours(pair[0], false), trimVolumeHours(pair[1], false)];
    }
    return out;
}

function createArc(from: Position, to: Position, bend = 0.18, steps = 20): Position[] {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const cx = (from[0] + to[0]) / 2 - dy * bend, cy = (from[1] + to[1]) / 2 + dx * bend;
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps, u = 1 - t;
        return [u * u * from[0] + 2 * u * t * cx + t * t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1]];
    });
}

export function buildTrainVolume(
    origins: TrainNodeInput[], dests: TrainNodeInput[], same: boolean, tracks: Record<string, Position[]>,
    data: VolumeData | undefined, filter: VolumeFilter, selected: string | null, flow: Flow,
    routed?: Record<string, [number[], number[]]>, capacity?: Record<string, [number[], number[]]>
): VolumeMap {
    const day = filter.weekday ? 0 : 1, omap = new Map(origins.map(item => [item.code, item])), dmap = new Map(dests.map(item => [item.code, item]));
    const focused = Boolean(selected && (omap.has(selected) || (!same && dmap.has(selected))));
    const dir: Flow = !same && focused ? (!omap.has(selected!) ? "to" : !dmap.has(selected!) ? "from" : flow) : flow;
    const targets = same ? origins : dests, nodes = new Map<string, VolumeNode>();
    for (const o of origins) {
        nodes.set(o.code, {
            id: o.code, code: o.code, codes: o.codes, name: o.name, coordinates: o.coordinates,
            boardings: 0, alightings: 0, value: 0, ...(!same && { role: "origin" as const }),
        });
    }
    if (!same) {
        for (const d of dests) {
            if (!nodes.has(d.code)) {
                nodes.set(d.code, {
                    id: d.code, code: d.code, codes: d.codes, name: d.name, coordinates: d.coordinates,
                    boardings: 0, alightings: 0, value: 0, role: "dest",
                });
            }
        }
    }
    const adj = new Map<string, string[]>();
    const edges = new Map<string, { a: string; b: string; coordinates: Position[]; forward: number; backward: number }>();
    if (same || (!focused && routed)) {
        for (const [key, coords] of Object.entries(tracks)) {
            const [u, v] = key.split("-");
            if (!u || !v || (same && (!omap.has(u) || !omap.has(v)))) continue;
            if (same) {
                (adj.get(u) ?? adj.set(u, []).get(u)!).push(v);
                (adj.get(v) ?? adj.set(v, []).get(v)!).push(u);
            }
            const a = u < v ? u : v, b = u < v ? v : u, id = `${a}-${b}`;
            if (!edges.has(id)) {
                edges.set(id, { a, b, coordinates: (u < v ? coords : coords.toReversed()).map(([x, y]) => [x, y]), forward: 0, backward: 0 });
            }
        }
    }
    const paths = new Map<string, Map<string, string[]>>();
    const accumulate = (from: string, to: string, count: number) => {
        let seen = paths.get(from);
        if (!seen) {
            seen = new Map([[from, [from]]]);
            const queue = [from];
            for (const cur of queue) {
                for (const next of adj.get(cur) ?? []) {
                    if (!seen.has(next)) { seen.set(next, [...seen.get(cur)!, next]); queue.push(next); }
                }
            }
            paths.set(from, seen);
        }
        const route = seen.get(to);
        if (!route || route.length < 2) return;
        for (let i = 1; i < route.length; i++) {
            const u = route[i - 1], w = route[i], edge = edges.get(u < w ? `${u}-${w}` : `${w}-${u}`);
            if (edge) if (u < w) edge.forward += count; else edge.backward += count;
        }
    };
    const arcs: VolumeArc[] = [];
    if (data) {
        if (!focused) {
            for (const o of origins) {
                const row = data[o.code];
                if (!row) continue;
                for (const d of targets) {
                    if (o.code === d.code) continue;
                    const count = getVolumeCount(row[d.code]?.[day], filter);
                    if (!count) continue;
                    nodes.get(o.code)!.boardings += count;
                    nodes.get(d.code)!.alightings += count;
                    if (same && !routed) accumulate(o.code, d.code, count);
                }
            }
            if (routed) {
                for (const edge of edges.values()) {
                    edge.forward = getVolumeCount(routed[`${edge.a}-${edge.b}`]?.[day], filter);
                    edge.backward = getVolumeCount(routed[`${edge.b}-${edge.a}`]?.[day], filter);
                }
            }
            for (const node of nodes.values()) node.value = node.boardings + node.alightings;
        } else if (dir === "from") {
            const origin = omap.get(selected!)!, row = data[origin.code];
            let total = 0;
            for (const d of targets) {
                if (d.code === origin.code) continue;
                const count = getVolumeCount(row?.[d.code]?.[day], filter);
                nodes.get(d.code)!.value = count;
                total += count;
                if (count) {
                    if (same) accumulate(origin.code, d.code, count);
                    else arcs.push({
                        from: origin.code, to: d.code, fromName: origin.name, toName: d.name,
                        coordinates: createArc(origin.coordinates, d.coordinates), value: count,
                    });
                }
            }
            nodes.get(origin.code)!.boardings = nodes.get(origin.code)!.value = total;
            if (total) for (const d of targets) if (d.code !== origin.code) nodes.get(d.code)!.share = nodes.get(d.code)!.value / total;
        } else {
            const dest = (same ? omap : dmap).get(selected!)!;
            let total = 0;
            for (const o of origins) {
                if (o.code === dest.code) continue;
                const count = getVolumeCount(data[o.code]?.[dest.code]?.[day], filter);
                nodes.get(o.code)!.value = count;
                total += count;
                if (count) {
                    if (same) accumulate(o.code, dest.code, count);
                    else arcs.push({
                        from: o.code, to: dest.code, fromName: o.name, toName: dest.name,
                        coordinates: createArc(o.coordinates, dest.coordinates), value: count,
                    });
                }
            }
            nodes.get(dest.code)!.alightings = nodes.get(dest.code)!.value = total;
            if (total) for (const o of origins) if (o.code !== dest.code) nodes.get(o.code)!.share = nodes.get(o.code)!.value / total;
        }
    }
    const percent = Boolean(!focused && capacity && (same || routed));
    const segments: VolumeSegment[] = [...edges.values()].map(edge => {
        const fcap = percent ? getVolumeCount(capacity![`${edge.a}-${edge.b}`]?.[day], { day: filter.day, hour: filter.hour }) : 0;
        const bcap = percent ? getVolumeCount(capacity![`${edge.b}-${edge.a}`]?.[day], { day: filter.day, hour: filter.hour }) : 0;
        const fpct = toPercent(edge.forward, fcap), bpct = toPercent(edge.backward, bcap);
        return {
            from: edge.a, to: edge.b, fromName: omap.get(edge.a)?.name ?? dmap.get(edge.a)?.name ?? edge.a,
            toName: omap.get(edge.b)?.name ?? dmap.get(edge.b)?.name ?? edge.b, coordinates: edge.coordinates,
            forward: edge.forward, backward: edge.backward, value: edge.forward + edge.backward,
            ...(percent ? { pct: Math.max(fpct, bpct), fpct, bpct } : {}),
        };
    });
    return finalizeVolumes(
        "train", filter, percent, focused ? selected : null, focused ? nodes.get(selected!) : undefined, dir, [...nodes.values()], segments, arcs
    );
}

const order = (lines: Record<string, FeatureCollection>, first: string) => {
    const keys = Object.keys(trainLines);
    return (first === "ALL" ? keys : [first, ...keys.filter(id => id !== first)]).map(id => lines[id]);
};

const pickStations = (line: string, first: string) => {
    if (line !== "ALL") return getTrainLine(line)?.stations ?? [];
    const lead = first === "ALL" ? "EWL" : first, list = [], seen = new Set<string>();
    for (const id of [lead, ...Object.keys(trainLines).filter(k => k !== lead)]) {
        for (const station of getTrainLine(id)?.stations ?? []) {
            if (seen.has(station.english)) continue;
            seen.add(station.english);
            list.push(station);
        }
    }
    return list;
};

const toNodes = (input: FeatureCollection | (FeatureCollection | undefined)[] | undefined) => {
    const list: { code: string; codes: string; name: string; coordinates: Position; lineCode: string }[] = [];
    const seen = new Set<string>(), names = new Set<string>();
    for (const collection of Array.isArray(input) ? input : [input]) {
        for (const { geometry, properties } of collection?.features ?? []) {
            if (geometry.type !== "Point" || !properties?.code) continue;
            const name = properties.stationName || properties.name;
            if (seen.has(properties.code) || (name && names.has(name))) continue;
            seen.add(properties.code);
            if (name) names.add(name);
            list.push({
                code: properties.code, codes: properties.stationCodes || properties.code,
                name, coordinates: geometry.coordinates, lineCode: properties.lineCode,
            });
        }
    }
    return list;
};

export function buildTrainScope(
    data: { tracks: Record<string, Position[]>; lines: Record<string, FeatureCollection>; line?: string }, orig: string, dest: string
) {
    const { line, lines } = data, same = orig !== "ALL" && orig === dest;
    const codes = (a: string, b: string) => pickStations(a, b).map(row => row.code.split(" ")[0]);
    const nodes = (a: string, b: string) => toNodes(a === "ALL" ? order(lines, b) : lines[a]);
    const query: TrainQuery = { mode: "train", origins: codes(orig, dest), dests: codes(dest, orig), line: same ? orig : "ALL" };
    const from = nodes(orig, dest), to = same ? from : nodes(dest, orig);
    let tracks = data.tracks, target: FeatureCollection | null = null;
    if (orig === "ALL" || dest === "ALL") {
        if (line) target = { type: "FeatureCollection", features: Object.values(lines).flatMap(item => item.features) };
    } else {
        const prefixes = new Set([...trainLines[orig].prefixes, ...trainLines[dest].prefixes]);
        tracks = Object.fromEntries(Object.entries(tracks).filter(([key]) => key.split("-").every(id => prefixes.has(id.slice(0, 2)))));
        target = same ? lines[orig] ?? null : {
            type: "FeatureCollection", features: [...(lines[orig]?.features ?? []), ...(lines[dest]?.features ?? [])],
        };
    }
    return { from, to, same, tracks, target, query };
}
