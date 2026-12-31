import { getTrainLine, trainLines } from "./train";

import type { Position } from "geojson";
import type * as maplibre from "maplibre-gl";
import type { BusStopType, VolumeMapType, VolumeModeType } from "../types";

type VolumeFilterType = { weekday: boolean; day: boolean; hour: number; days: number };

type VolumeNodeType = {
    id: string | number;
    code: string;
    codes?: string;
    name: string;
    coordinates: Position;
    boardings: number;
    alightings: number;
    value: number;
    share?: number;
    role?: "origin" | "dest";
};

type VolumeSegmentType = {
    from: string;
    to: string;
    fromName: string;
    toName: string;
    coordinates: Position[];
    forward: number;
    backward: number;
    value: number;
    pct?: number;
    fpct?: number;
    bpct?: number;
};

type VolumeArcType = {
    from: string;
    to: string;
    fromName: string;
    toName: string;
    coordinates: Position[];
    value: number;
};

type VolumeColorsType = { disabled: string; info: string; success: string; warning: string; error: string };

export type VolumeMapDataType = {
    mode: VolumeModeType;
    day: boolean;
    scale: number;
    percent?: boolean;
    selected: string | number | null;
    selectedNode?: VolumeNodeType;
    flow: "from" | "to";
    nodes: VolumeNodeType[];
    segments: VolumeSegmentType[];
    arcs: VolumeArcType[];
    maxNode: number;
    maxSegment: number;
    maxArc: number;
};

type TrainNodeInputType = { code: string; codes: string; name: string; coordinates: Position; lineCode: string };

export function getVolumeCount(counts: number[] | undefined, { day, hour, days = 1 }: { day: boolean; hour: number; days?: number }) {
    return Math.round((counts?.length
        ? day ? counts.slice(1).reduce((a, b) => a + b, 0) : (hour >= counts[0] ? counts[hour - counts[0] + 1] ?? 0 : 0) : 0) / days);
}

export function getVolumeScale(mode: VolumeModeType, day: boolean, aggregate = false) {
    return (mode === "train" ? 10 : 1) * (day ? 10 : 1) * (aggregate ? 5 : 1);
}

export function getVolumeColor(colors: VolumeColorsType, scale?: number): maplibre.ExpressionSpecification {
    const prop = scale ? "value" : "pct", stops = scale ? [2 * scale, 10 * scale, 50 * scale] : [33, 67, 100];
    return [
        "case", ["<=", ["get", prop], 0], colors.disabled,
        ["interpolate", ["linear"], ["get", prop], 0, colors.info, stops[0], colors.success, stops[1], colors.warning, stops[2], colors.error],
    ];
}

export function trimVolumeHours(hours: number[], round = true) {
    const start = hours.findIndex(v => v > 0);
    if (start === -1) return [];
    const slice = hours.slice(start, hours.findLastIndex(v => v > 0) + 1);
    return [start, ...(round ? slice.map(v => Math.round(v * 100) / 100) : slice)];
}

export function groupTrainVolumes(data: VolumeMapType, from: string, to: string): VolumeMapType {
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
    const out: VolumeMapType = {};
    for (const [o, dests] of Object.entries(raw)) {
        out[o] = {};
        for (const [d, pair] of Object.entries(dests)) out[o][d] = [trimVolumeHours(pair[0], false), trimVolumeHours(pair[1], false)];
    }
    return out;
}

function toPercent(load: number, cap: number) {
    return cap > 0 && load > 0 ? Math.max(1, Math.round(load / cap * 100)) : 0;
}

function createArc(from: Position, to: Position, bend = 0.18, steps = 20): Position[] {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const cx = (from[0] + to[0]) / 2 - dy * bend, cy = (from[1] + to[1]) / 2 + dx * bend;
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps, u = 1 - t;
        return [u * u * from[0] + 2 * u * t * cx + t * t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1]];
    });
}

function finalizeVolumes(
    mode: VolumeModeType, filter: VolumeFilterType, percent: boolean, selected: string | number | null, selectedNode: VolumeNodeType | undefined,
    flow: "from" | "to", nodes: VolumeNodeType[], segments: VolumeSegmentType[], arcs: VolumeArcType[] = []
): VolumeMapDataType {
    return {
        mode, day: filter.day, scale: getVolumeScale(mode, filter.day, selected === null), percent,
        selected, selectedNode, flow, nodes, segments, arcs,
        maxNode: Math.max(1, ...nodes.filter(n => selected === null || n.id !== selected).map(n => n.value)),
        maxSegment: Math.max(1, ...segments.map(s => s.value)), maxArc: Math.max(1, ...arcs.map(a => a.value)),
    };
}

export function buildBusVolumes(
    route: BusStopType[], paths: Position[][], data: VolumeMapType | undefined, filter: VolumeFilterType,
    selected: number | null, flow: "from" | "to", capacity?: [number[], number[]]
): VolumeMapDataType {
    const day = filter.weekday ? 0 : 1, focused = selected !== null && selected >= 0 && selected < route.length;
    const nodes: VolumeNodeType[] = route.map((stop, i) => ({
        id: i, code: stop.BusStopCode, name: stop.BusStopName, coordinates: [stop.Longitude, stop.Latitude], boardings: 0, alightings: 0, value: 0,
    }));
    const loads = Array<number>(Math.max(0, route.length - 1)).fill(0);
    if (data) {
        if (!focused) {
            for (let i = 0; i < route.length; i++) {
                const row = data[route[i].BusStopCode];
                if (!row) continue;
                for (let j = i + 1; j < route.length; j++) {
                    const count = getVolumeCount(row[route[j].BusStopCode]?.[day], filter);
                    if (!count) continue;
                    nodes[i].boardings += count;
                    nodes[j].alightings += count;
                    for (let k = i; k < j; k++) loads[k] += count;
                }
            }
            for (const node of nodes) node.value = node.boardings + node.alightings;
        } else if (flow === "from") {
            const row = data[route[selected].BusStopCode];
            let total = 0;
            for (let j = selected + 1; j < route.length; j++) {
                const count = getVolumeCount(row?.[route[j].BusStopCode]?.[day], filter);
                nodes[j].value = count;
                total += count;
                for (let k = selected; k < j; k++) loads[k] += count;
            }
            nodes[selected].boardings = nodes[selected].value = total;
            if (total) for (let j = selected + 1; j < route.length; j++) nodes[j].share = nodes[j].value / total;
        } else {
            let total = 0;
            for (let i = 0; i < selected; i++) {
                const count = getVolumeCount(data[route[i].BusStopCode]?.[route[selected].BusStopCode]?.[day], filter);
                nodes[i].value = count;
                total += count;
                for (let k = i; k < selected; k++) loads[k] += count;
            }
            nodes[selected].alightings = nodes[selected].value = total;
            if (total) for (let i = 0; i < selected; i++) nodes[i].share = nodes[i].value / total;
        }
    }
    const percent = Boolean(!focused && capacity);
    const cap = percent ? getVolumeCount(capacity![day], { day: filter.day, hour: filter.hour }) : 0;
    const segments: VolumeSegmentType[] = route.slice(0, -1).map((stop, i) => ({
        from: stop.BusStopCode, to: route[i + 1].BusStopCode, fromName: stop.BusStopName, toName: route[i + 1].BusStopName,
        coordinates: paths[i] ?? [[stop.Longitude, stop.Latitude], [route[i + 1].Longitude, route[i + 1].Latitude]],
        forward: loads[i], backward: 0, value: loads[i], ...(percent ? { pct: toPercent(loads[i], cap) } : {}),
    }));
    return finalizeVolumes("bus", filter, percent, focused ? selected : null, focused ? nodes[selected] : undefined, flow, nodes, segments);
}

export function buildTrainVolumes(
    origins: TrainNodeInputType[], dests: TrainNodeInputType[], same: boolean, tracks: Record<string, Position[]>,
    data: VolumeMapType | undefined, filter: VolumeFilterType, selected: string | null, flow: "from" | "to",
    routed?: Record<string, [number[], number[]]>, capacity?: Record<string, [number[], number[]]>
): VolumeMapDataType {
    const day = filter.weekday ? 0 : 1, omap = new Map(origins.map(item => [item.code, item])), dmap = new Map(dests.map(item => [item.code, item]));
    const focused = Boolean(selected && (omap.has(selected) || (!same && dmap.has(selected))));
    const dir: "from" | "to" = !same && focused ? (!omap.has(selected!) ? "to" : !dmap.has(selected!) ? "from" : flow) : flow;
    const targets = same ? origins : dests, nodes = new Map<string, VolumeNodeType>();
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
    const arcs: VolumeArcType[] = [];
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
    const segments: VolumeSegmentType[] = [...edges.values()].map(edge => {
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

export type VolumeMetaType = { codes?: string; name: string; coordinates: Position };

export type NodeVolumeDataType = VolumeMapDataType & { hourly: [number[], number[]] };

export function buildNodeVolumes(
    mode: VolumeModeType, anchor: { code: string; codes?: string; name: string; coordinates?: Position },
    data: VolumeMapType | undefined, meta: Record<string, VolumeMetaType> | undefined, filter: VolumeFilterType, flow: "from" | "to"
): NodeVolumeDataType {
    const day = filter.weekday ? 0 : 1, board = Array<number>(24).fill(0), alight = Array<number>(24).fill(0);
    const add = (target: number[], counts: number[] | undefined) => {
        if (!counts?.length) return;
        for (let i = 1; i < counts.length; i++) target[counts[0] + i - 1] += counts[i];
    };
    let boardings = 0, alightings = 0;
    const peers: VolumeNodeType[] = [];
    if (data) {
        for (const [dest, pair] of Object.entries(data[anchor.code] ?? {})) {
            if (dest === anchor.code) continue;
            add(board, pair[day]);
            const count = getVolumeCount(pair[day], filter);
            boardings += count;
            if (flow === "from" && count > 0) {
                const info = meta?.[dest];
                peers.push({
                    id: dest, code: dest, codes: info?.codes, name: info?.name ?? dest, coordinates: info?.coordinates ?? [],
                    boardings: 0, alightings: count, value: count,
                });
            }
        }
        for (const [origin, entries] of Object.entries(data)) {
            if (origin === anchor.code || !entries[anchor.code]) continue;
            const pair = entries[anchor.code];
            add(alight, pair[day]);
            const count = getVolumeCount(pair[day], filter);
            alightings += count;
            if (flow === "to" && count > 0) {
                const info = meta?.[origin];
                peers.push({
                    id: origin, code: origin, codes: info?.codes, name: info?.name ?? origin, coordinates: info?.coordinates ?? [],
                    boardings: count, alightings: 0, value: count,
                });
            }
        }
    }
    const total = flow === "from" ? boardings : alightings;
    peers.sort((a, b) => b.value - a.value);
    if (total) for (const peer of peers) peer.share = peer.value / total;
    const head: VolumeNodeType = {
        id: anchor.code, code: anchor.code, codes: anchor.codes, name: anchor.name,
        coordinates: anchor.coordinates ?? meta?.[anchor.code]?.coordinates ?? [],
        boardings, alightings, value: total,
    };
    return {
        ...finalizeVolumes(mode, filter, false, anchor.code, head, flow, [head, ...peers], []),
        hourly: [board.map(v => Math.round(v / filter.days)), alight.map(v => Math.round(v / filter.days))],
    };
}
