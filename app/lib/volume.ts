import { getTrainLine, trainLines } from "./train";

import type { FeatureCollection, LineString, Position } from "geojson";
import type * as maplibre from "maplibre-gl";
import type { BusStopType, TrainStationType, VolumeMapType, VolumeModeType } from "../types";

export type VolumeFilterType = { weekday: boolean; day: boolean; hour: number; days: number };

export type VolumeNodeType = {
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

export type VolumeSegmentType = {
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

export type VolumeArcType = {
    from: string;
    to: string;
    fromName: string;
    toName: string;
    coordinates: Position[];
    value: number;
};

export type VolumeColorsType = { disabled: string; info: string; success: string; warning: string; error: string };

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

export type TrainNodeInputType = { code: string; codes: string; name: string; coordinates: Position; lineCode: string };

export function getDestTrainStations(line: string, target: string): TrainStationType[] {
    if (target !== "ALL") return getTrainLine(target)?.stations ?? [];
    const list: TrainStationType[] = [], seen = new Set<string>();
    for (const id of [line, ...Object.keys(trainLines).filter(k => k !== line)]) {
        for (const station of getTrainLine(id)?.stations ?? []) {
            if (seen.has(station.english)) continue;
            seen.add(station.english);
            list.push(station);
        }
    }
    return list;
}

export function toTrainNodes(input: FeatureCollection | (FeatureCollection | undefined)[] | undefined): TrainNodeInputType[] {
    const list: TrainNodeInputType[] = [], seen = new Set<string>(), names = new Set<string>();
    const collections = Array.isArray(input) ? input : [input];
    for (const collection of collections) {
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
}

export function getVolumeCount(counts: number[] | undefined, { day, hour, days }: Pick<VolumeFilterType, "day" | "hour" | "days">) {
    return Math.round((counts?.length
        ? day ? counts.slice(1).reduce((a, b) => a + b, 0) : (hour >= counts[0] ? counts[hour - counts[0] + 1] ?? 0 : 0) : 0) / days);
}

export function getCapacity(hours: number[] | undefined, { day, hour }: Pick<VolumeFilterType, "day" | "hour">) {
    return hours?.length
        ? (day ? hours.slice(1).reduce((a, b) => a + b, 0) : (hour >= hours[0] ? hours[hour - hours[0] + 1] ?? 0 : 0)) : 0;
}

export function getVolumeScale(mode: VolumeModeType, day: boolean, aggregate = false) {
    return (mode === "train" ? 10 : 1) * (day ? 10 : 1) * (aggregate ? 5 : 1);
}

export function volumeColorExpr(scale: number, colors: VolumeColorsType): maplibre.ExpressionSpecification {
    return [
        "case", ["<=", ["get", "value"], 0], colors.disabled,
        ["interpolate", ["linear"], ["get", "value"],
            0, colors.info, 2 * scale, colors.success, 10 * scale, colors.warning, 50 * scale, colors.error],
    ];
}

export function percentColorExpr(colors: VolumeColorsType): maplibre.ExpressionSpecification {
    return [
        "case", ["<=", ["get", "pct"], 0], colors.disabled,
        ["interpolate", ["linear"], ["get", "pct"], 0, colors.info, 33, colors.success, 67, colors.warning, 100, colors.error],
    ];
}

export function createArc(from: Position, to: Position, bend = 0.18, steps = 20): Position[] {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    const cx = (from[0] + to[0]) / 2 - dy * bend, cy = (from[1] + to[1]) / 2 + dx * bend;
    return Array.from({ length: steps + 1 }, (_, i) => {
        const t = i / steps, u = 1 - t;
        return [u * u * from[0] + 2 * u * t * cx + t * t * to[0], u * u * from[1] + 2 * u * t * cy + t * t * to[1]];
    });
}

export function sliceBusSegments(network: FeatureCollection<LineString>, route: BusStopType[]): Position[][] {
    if (route.length < 2) return [];
    const lines = network.features.map(f => f.geometry.coordinates).filter(list => list.length > 1);
    const poly: Position[] = [];
    for (const [i, raw] of lines.entries()) {
        const list = [...raw];
        const prev = poly.at(-1) ?? [route[0].Longitude, route[0].Latitude];
        if (Math.hypot(list.at(-1)![0] - prev[0], list.at(-1)![1] - prev[1]) < Math.hypot(list[0][0] - prev[0], list[0][1] - prev[1])) {
            list.reverse();
        }
        poly.push(...(i ? list.slice(1) : list));
    }
    if (poly.length < 2) {
        return route.slice(0, -1).map((stop, i) => [[stop.Longitude, stop.Latitude], [route[i + 1].Longitude, route[i + 1].Latitude]]);
    }
    const cum = [0];
    for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
    const snaps: { index: number; dist: number; point: Position }[] = [];
    let floor = 0;
    for (const stop of route) {
        const target = (stop.Distance - route[0].Distance) / 111.32;
        let best = Infinity, chosen = { index: floor, dist: cum[floor], point: [stop.Longitude, stop.Latitude] as Position };
        for (let i = Math.max(1, floor + 1); i < poly.length; i++) {
            const [x, y] = poly[i - 1], dx = poly[i][0] - x, dy = poly[i][1] - y, len = Math.hypot(dx, dy);
            if (!len) continue;
            const t = Math.max(0, Math.min(1, ((stop.Longitude - x) * dx + (stop.Latitude - y) * dy) / len ** 2));
            const px = x + t * dx, py = y + t * dy, dist = cum[i - 1] + t * len;
            const score = Math.hypot(px - stop.Longitude, py - stop.Latitude) + Math.abs(dist - target) * 0.01;
            if (score < best) { best = score; chosen = { index: i - 1, dist, point: [px, py] }; }
        }
        floor = chosen.index;
        snaps.push(chosen);
    }
    return route.slice(0, -1).map((stop, i) => {
        const a = snaps[i], b = snaps[i + 1];
        if (!a || !b || b.dist < a.dist) return [[stop.Longitude, stop.Latitude], [route[i + 1].Longitude, route[i + 1].Latitude]];
        return [a.point, ...poly.slice(a.index + 1, b.index + 1), b.point];
    });
}

export function computeBusVolumes(
    route: BusStopType[], paths: Position[][], data: VolumeMapType | undefined, filter: VolumeFilterType,
    selected: number | null, flow: "from" | "to", capacity?: [number[], number[]]
): VolumeMapDataType {
    const day = filter.weekday ? 0 : 1, focused = selected !== null && selected >= 0 && selected < route.length;
    const nodes: VolumeNodeType[] = route.map((stop, i) => ({
        id: i, code: stop.BusStopCode, name: stop.BusStopName, coordinates: [stop.Longitude, stop.Latitude],
        boardings: 0, alightings: 0, value: 0,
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
            nodes[selected].boardings = total;
            nodes[selected].value = total;
            if (total) for (let j = selected + 1; j < route.length; j++) nodes[j].share = nodes[j].value / total;
        } else {
            let total = 0;
            for (let i = 0; i < selected; i++) {
                const count = getVolumeCount(data[route[i].BusStopCode]?.[route[selected].BusStopCode]?.[day], filter);
                nodes[i].value = count;
                total += count;
                for (let k = i; k < selected; k++) loads[k] += count;
            }
            nodes[selected].alightings = total;
            nodes[selected].value = total;
            if (total) for (let i = 0; i < selected; i++) nodes[i].share = nodes[i].value / total;
        }
    }
    const cap = !focused && capacity ? getCapacity(capacity[day], filter) : 0;
    const segments: VolumeSegmentType[] = route.slice(0, -1).map((stop, i) => ({
        from: stop.BusStopCode, to: route[i + 1].BusStopCode, fromName: stop.BusStopName, toName: route[i + 1].BusStopName,
        coordinates: paths[i] ?? [[stop.Longitude, stop.Latitude], [route[i + 1].Longitude, route[i + 1].Latitude]],
        forward: loads[i], backward: 0, value: loads[i],
        ...(cap > 0 ? { pct: loads[i] > 0 ? Math.max(1, Math.round(loads[i] / cap * 100)) : 0 } : {}),
    }));
    const max = {
        node: Math.max(1, ...nodes.filter((_, i) => !focused || i !== selected).map(n => n.value)),
        segment: Math.max(1, ...segments.map(s => s.value)),
    };
    return {
        mode: "bus", day: filter.day, scale: getVolumeScale("bus", filter.day, !focused), percent: cap > 0,
        selected: focused ? selected : null, selectedNode: focused ? nodes[selected] : undefined,
        flow, nodes, segments, arcs: [], maxNode: max.node, maxSegment: max.segment, maxArc: 1,
    };
}

export function computeTrainVolumes(
    origins: TrainNodeInputType[], dests: TrainNodeInputType[], same: boolean, tracks: Record<string, Position[]>,
    data: VolumeMapType | undefined, filter: VolumeFilterType, selected: string | null, flow: "from" | "to",
    routed?: Record<string, [number[], number[]]>, capacity?: Record<string, [number[], number[]]>
): VolumeMapDataType {
    const day = filter.weekday ? 0 : 1;
    const omap = new Map(origins.map(item => [item.code, item]));
    const dmap = new Map(dests.map(item => [item.code, item]));
    const focused = Boolean(selected && (omap.has(selected) || (!same && dmap.has(selected))));

    if (same) {
        const adj = new Map<string, string[]>();
        const edges = new Map<string, { a: string; b: string; coordinates: Position[]; forward: number; backward: number }>();
        for (const [key, coords] of Object.entries(tracks)) {
            const [a, b] = key.split("-");
            if (!omap.has(a) || !omap.has(b)) continue;
            (adj.get(a) ?? adj.set(a, []).get(a)!).push(b);
            (adj.get(b) ?? adj.set(b, []).get(b)!).push(a);
            const id = a < b ? `${a}-${b}` : `${b}-${a}`;
            if (!edges.has(id)) {
                edges.set(id, {
                    a: a < b ? a : b, b: a < b ? b : a,
                    coordinates: (a < b ? coords : coords.toReversed()).map(([x, y]) => [x, y]), forward: 0, backward: 0,
                });
            }
        }
        const paths = new Map<string, Map<string, string[]>>();
        const shortest = (start: string) => {
            if (paths.has(start)) return paths.get(start)!;
            const seen = new Map<string, string[]>([[start, [start]]]), queue = [start];
            for (const cur of queue) {
                for (const next of adj.get(cur) ?? []) {
                    if (!seen.has(next)) { seen.set(next, [...seen.get(cur)!, next]); queue.push(next); }
                }
            }
            paths.set(start, seen);
            return seen;
        };
        const nodes = new Map<string, VolumeNodeType>(origins.map(item => [item.code, {
            id: item.code, code: item.code, codes: item.codes, name: item.name, coordinates: item.coordinates,
            boardings: 0, alightings: 0, value: 0,
        }]));
        const accumulate = (from: string, to: string, count: number) => {
            const route = shortest(from).get(to);
            if (!route || route.length < 2) return;
            for (let i = 1; i < route.length; i++) {
                const u = route[i - 1], w = route[i], edge = edges.get(u < w ? `${u}-${w}` : `${w}-${u}`);
                if (!edge) continue;
                if (u < w) edge.forward += count; else edge.backward += count;
            }
        };
        if (data) {
            if (!focused) {
                for (const o of origins) {
                    const row = data[o.code];
                    if (!row) continue;
                    for (const d of origins) {
                        if (o.code === d.code) continue;
                        const count = getVolumeCount(row[d.code]?.[day], filter);
                        if (!count) continue;
                        nodes.get(o.code)!.boardings += count;
                        nodes.get(d.code)!.alightings += count;
                        if (!routed) accumulate(o.code, d.code, count);
                    }
                }
                if (routed) {
                    for (const edge of edges.values()) {
                        edge.forward = getVolumeCount(routed[`${edge.a}-${edge.b}`]?.[day], filter);
                        edge.backward = getVolumeCount(routed[`${edge.b}-${edge.a}`]?.[day], filter);
                    }
                }
                for (const node of nodes.values()) node.value = node.boardings + node.alightings;
            } else if (flow === "from") {
                const row = data[selected!];
                let total = 0;
                for (const d of origins) {
                    if (d.code === selected) continue;
                    const count = getVolumeCount(row?.[d.code]?.[day], filter);
                    nodes.get(d.code)!.value = count;
                    total += count;
                    if (count) accumulate(selected!, d.code, count);
                }
                nodes.get(selected!)!.boardings = total;
                nodes.get(selected!)!.value = total;
                if (total) for (const d of origins) if (d.code !== selected) nodes.get(d.code)!.share = nodes.get(d.code)!.value / total;
            } else {
                let total = 0;
                for (const o of origins) {
                    if (o.code === selected) continue;
                    const count = getVolumeCount(data[o.code]?.[selected!]?.[day], filter);
                    nodes.get(o.code)!.value = count;
                    total += count;
                    if (count) accumulate(o.code, selected!, count);
                }
                nodes.get(selected!)!.alightings = total;
                nodes.get(selected!)!.value = total;
                if (total) for (const o of origins) if (o.code !== selected) nodes.get(o.code)!.share = nodes.get(o.code)!.value / total;
            }
        }
        const list = [...nodes.values()], percent = Boolean(!focused && capacity);
        const segments: VolumeSegmentType[] = [...edges.values()].map(edge => {
            const fcap = percent ? getCapacity(capacity![`${edge.a}-${edge.b}`]?.[day], filter) : 0;
            const bcap = percent ? getCapacity(capacity![`${edge.b}-${edge.a}`]?.[day], filter) : 0;
            const fpct = fcap > 0 && edge.forward > 0 ? Math.max(1, Math.round(edge.forward / fcap * 100)) : 0;
            const bpct = bcap > 0 && edge.backward > 0 ? Math.max(1, Math.round(edge.backward / bcap * 100)) : 0;
            return {
                from: edge.a, to: edge.b, fromName: omap.get(edge.a)!.name, toName: omap.get(edge.b)!.name,
                coordinates: edge.coordinates, forward: edge.forward, backward: edge.backward, value: edge.forward + edge.backward,
                ...(percent ? { pct: Math.max(fpct, bpct), fpct, bpct } : {}),
            };
        });
        return {
            mode: "train", day: filter.day, scale: getVolumeScale("train", filter.day, !focused), percent,
            selected: focused ? selected : null, selectedNode: focused ? nodes.get(selected!) : undefined,
            flow, nodes: list, segments, arcs: [],
            maxNode: Math.max(1, ...list.filter(n => !focused || n.id !== selected).map(n => n.value)),
            maxSegment: Math.max(1, ...segments.map(s => s.value)), maxArc: 1,
        };
    }

    const nodes = new Map<string, VolumeNodeType>();
    for (const o of origins) {
        nodes.set(o.code, {
            id: o.code, code: o.code, codes: o.codes, name: o.name, coordinates: o.coordinates,
            boardings: 0, alightings: 0, value: 0, role: "origin",
        });
    }
    for (const d of dests) {
        if (!nodes.has(d.code)) {
            nodes.set(d.code, {
                id: d.code, code: d.code, codes: d.codes, name: d.name, coordinates: d.coordinates,
                boardings: 0, alightings: 0, value: 0, role: "dest",
            });
        }
    }
    const arcs: VolumeArcType[] = [];
    const dir: "from" | "to" = focused
        ? (!omap.has(selected!) ? "to" : !dmap.has(selected!) ? "from" : flow) : flow;
    if (data) {
        if (!focused) {
            for (const o of origins) {
                const row = data[o.code];
                if (!row) continue;
                for (const d of dests) {
                    if (o.code === d.code) continue;
                    const count = getVolumeCount(row[d.code]?.[day], filter);
                    if (!count) continue;
                    nodes.get(o.code)!.boardings += count;
                    nodes.get(d.code)!.alightings += count;
                }
            }
            for (const node of nodes.values()) node.value = node.boardings + node.alightings;
        } else if (dir === "from") {
            const origin = omap.get(selected!)!, row = data[origin.code];
            let total = 0;
            for (const d of dests) {
                if (d.code === origin.code) continue;
                const count = getVolumeCount(row?.[d.code]?.[day], filter);
                nodes.get(d.code)!.value = count;
                total += count;
                if (count) {
                    arcs.push({
                        from: origin.code, to: d.code, fromName: origin.name, toName: d.name,
                        coordinates: createArc(origin.coordinates, d.coordinates), value: count,
                    });
                }
            }
            nodes.get(origin.code)!.boardings = total;
            nodes.get(origin.code)!.value = total;
            if (total) for (const d of dests) if (d.code !== origin.code) nodes.get(d.code)!.share = nodes.get(d.code)!.value / total;
        } else {
            const dest = dmap.get(selected!)!;
            let total = 0;
            for (const o of origins) {
                if (o.code === dest.code) continue;
                const count = getVolumeCount(data[o.code]?.[dest.code]?.[day], filter);
                nodes.get(o.code)!.value = count;
                total += count;
                if (count) {
                    arcs.push({
                        from: o.code, to: dest.code, fromName: o.name, toName: dest.name,
                        coordinates: createArc(o.coordinates, dest.coordinates), value: count,
                    });
                }
            }
            nodes.get(dest.code)!.alightings = total;
            nodes.get(dest.code)!.value = total;
            if (total) for (const o of origins) if (o.code !== dest.code) nodes.get(o.code)!.share = nodes.get(o.code)!.value / total;
        }
    }
    const list = [...nodes.values()], percent = Boolean(!focused && routed && capacity);
    const segments: VolumeSegmentType[] = [];
    if (!focused && routed) {
        const seen = new Set<string>();
        for (const [key, coords] of Object.entries(tracks)) {
            const [u, v] = key.split("-");
            if (!u || !v) continue;
            const a = u < v ? u : v, b = u < v ? v : u, id = `${a}-${b}`;
            if (seen.has(id)) continue;
            seen.add(id);
            const forward = getVolumeCount(routed[`${a}-${b}`]?.[day], filter);
            const backward = getVolumeCount(routed[`${b}-${a}`]?.[day], filter);
            const fcap = percent ? getCapacity(capacity![`${a}-${b}`]?.[day], filter) : 0;
            const bcap = percent ? getCapacity(capacity![`${b}-${a}`]?.[day], filter) : 0;
            const fpct = fcap > 0 && forward > 0 ? Math.max(1, Math.round(forward / fcap * 100)) : 0;
            const bpct = bcap > 0 && backward > 0 ? Math.max(1, Math.round(backward / bcap * 100)) : 0;
            segments.push({
                from: a, to: b, fromName: omap.get(a)?.name ?? dmap.get(a)?.name ?? a, toName: omap.get(b)?.name ?? dmap.get(b)?.name ?? b,
                coordinates: (u < v ? coords : coords.toReversed()).map(([x, y]) => [x, y]),
                forward, backward, value: forward + backward,
                ...(percent ? { pct: Math.max(fpct, bpct), fpct, bpct } : {}),
            });
        }
    }
    return {
        mode: "train", day: filter.day, scale: getVolumeScale("train", filter.day, !focused), percent,
        selected: focused ? selected : null, selectedNode: focused ? nodes.get(selected!) : undefined,
        flow: dir, nodes: list, segments, arcs,
        maxNode: Math.max(1, ...list.filter(n => !focused || n.id !== selected).map(n => n.value)),
        maxSegment: Math.max(1, ...segments.map(s => s.value)), maxArc: Math.max(1, ...arcs.map(a => a.value)),
    };
}
