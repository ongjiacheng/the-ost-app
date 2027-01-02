import type { Position, FeatureCollection } from "geojson";
import type { Flow, Mode, NodeRef } from "./transport";
import { getDayType } from "./time";
import type { BusCall } from "./bus";
import { getTrainLine, trainLines } from "./train";
import { buildArc } from "./geometry";

export type VolumePeriods = Record<Mode, string[]>;
export type VolumeData = Record<string, Record<string, [number[], number[]]>>;

export type VolumeFilter = { weekday: boolean; day: boolean; hour: number; days: number };

export type VolumeNode = {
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

export type VolumeSegment = VolumeArc & {
    forward: number;
    backward: number;
    pct?: number;
    fpct?: number;
    bpct?: number;
};

export type VolumeArc = {
    from: string;
    to: string;
    fromName: string;
    toName: string;
    coordinates: Position[];
    value: number;
};

export type VolumeMap = {
    mode: Mode;
    day: boolean;
    scale: number;
    percent?: boolean;
    selected: string | number | null;
    selectedNode?: VolumeNode;
    flow: Flow;
    nodes: VolumeNode[];
    segments: VolumeSegment[];
    arcs: VolumeArc[];
    maxNode: number;
    maxSegment: number;
    maxArc: number;
};

export type TrainNodeInput = { code: string; codes: string; name: string; coordinates: Position; lineCode: string };

export type VolumeMeta = { codes?: string; name: string; coordinates: Position };

export type NodeVolume = VolumeMap & { hourly: [number[], number[]] };

type Scope = { origins: string[]; dests: string[] };
export type NodeQuery = { mode: Mode; node: string[] };
export type BusQuery = Scope & { mode: "bus"; service: string; direction: number };
export type TrainQuery = Scope & { mode: "train"; line?: string };
export type VolumeQuery = NodeQuery | BusQuery | TrainQuery;

type Counts = Record<string, [number[], number[]]>;
export type VolumeResult<Q extends VolumeQuery = VolumeQuery> = { data: VolumeData } & (
    Q extends NodeQuery ? { nodes?: Record<string, VolumeMeta> }
        : Q extends BusQuery ? { capacity?: [number[], number[]]; weighted?: VolumeData }
            : { capacity?: Counts; segments?: Counts }
);

export type VolumeClock = { first: number; last: number; wait: number };
export type VolumeVisit = { edge: string; offset: number; board: boolean };

export function encodeVolumeQuery(query: VolumeQuery) {
    const params = new URLSearchParams({ Mode: query.mode });
    if ("node" in query) query.node.forEach(code => params.append("Node", code));
    else {
        if (query.mode === "train") {
            if (query.line) params.set("Line", query.line);
        } else if (query.service && query.direction) {
            params.set("Service", query.service);
            params.set("Direction", String(query.direction));
        }
        query.origins.forEach(code => params.append("Origin", code));
        query.dests.forEach(code => params.append("Destination", code));
    }
    return params.toString();
}

export function decodeVolumeQuery(params: URLSearchParams): VolumeQuery {
    const mode = params.get("Mode") === "train" ? "train" : "bus";
    const list = (key: string) => params.getAll(key).map(code => code.trim()).filter(Boolean);
    const node = list("Node");
    if (node.length) return { mode, node };
    const valid = (code: string) => mode === "train" || /^\d{5}$/.test(code);
    const origins = list("Origin").filter(valid), dests = list("Destination").filter(valid);
    return mode === "train" ? { mode, origins, dests, line: params.get("Line")?.trim().toUpperCase() }
        : { mode, origins, dests, service: params.get("Service")?.trim() ?? "", direction: Number(params.get("Direction")) };
}

export function volumeKey(scope: string, period: string) {
    return period ? `${scope}&Period=${encodeURIComponent(period)}` : scope;
}

export function countVolumeDays(period: string, weekday: boolean) {
    if (!period) return 1;
    const year = Number(period.slice(0, 4)), month = Number(period.slice(4));
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    let days = 0;
    for (let i = 1; i <= total; i++) if ((getDayType(Date.UTC(year, month - 1, i)) === "WD") === weekday) days++;
    return days;
}

export function getVolumeCount(counts: number[] | undefined, { day, hour, days = 1 }: { day: boolean; hour: number; days?: number }) {
    return Math.round((counts?.length
        ? day ? counts.slice(1).reduce((a, b) => a + b, 0) : (hour >= counts[0] ? counts[hour - counts[0] + 1] ?? 0 : 0) : 0) / days);
}

export function getVolumeScale(mode: Mode, day: boolean, aggregate = false) {
    return (mode === "train" ? 20 : 1) * (day ? 10 : 1) * (aggregate ? 5 : 1);
}

export function getVolumeStops({ mode, selected, scale }: Pick<VolumeMap, "mode" | "selected" | "scale">): [number, number, number] {
    return mode === "train" && selected === null ? [20 * scale, 50 * scale, 100 * scale] : [2 * scale, 10 * scale, 50 * scale];
}

export function getVolumeTier(count: number | null, scale: number) {
    return !count ? "text.disabled"
        : count <= 2 * scale ? "info.main"
            : count <= 10 * scale ? "success.main"
                : count <= 50 * scale ? "warning.main" : "error.main";
}

export function trimVolumeHours(hours: number[], round = true) {
    const start = hours.findIndex(v => v > 0);
    if (start === -1) return [];
    const slice = hours.slice(start, hours.findLastIndex(v => v > 0) + 1);
    return [start, ...(round ? slice.map(v => Math.round(v * 100) / 100) : slice)];
}

function toPercent(load: number, cap: number) {
    return cap > 0 && load > 0 ? Math.max(1, Math.round(load / cap * 100)) : 0;
}

function finalizeVolumes(
    mode: Mode, filter: VolumeFilter, percent: boolean, selected: string | number | null, selectedNode: VolumeNode | undefined,
    flow: Flow, nodes: VolumeNode[], segments: VolumeSegment[], arcs: VolumeArc[] = []
): VolumeMap {
    return {
        mode, day: filter.day, scale: getVolumeScale(mode, filter.day, selected === null), percent,
        selected, selectedNode, flow, nodes, segments, arcs,
        maxNode: Math.max(1, ...nodes.filter(n => selected === null || n.id !== selected).map(n => n.value)),
        maxSegment: Math.max(1, ...segments.map(s => s.value)), maxArc: Math.max(1, ...arcs.map(a => a.value)),
    };
}



export function buildBusVolume(
    route: BusCall[], paths: Position[][], data: VolumeData | undefined, filter: VolumeFilter,
    selected: number | null, flow: Flow, capacity?: [number[], number[]]
): VolumeMap {
    const day = filter.weekday ? 0 : 1, focused = selected !== null && selected >= 0 && selected < route.length;
    const nodes: VolumeNode[] = route.map(({ id, code, name, coordinates }) => ({
        id, code, name, coordinates, boardings: 0, alightings: 0, value: 0,
    }));
    const loads = Array<number>(route.length).fill(0);
    if (data) {
        if (!focused) {
            for (let i = 0; i < route.length; i++) {
                const row = data[route[i].code];
                if (!row) continue;
                for (let j = i + 1; j < route.length; j++) {
                    const count = getVolumeCount(row[route[j].code]?.[day], filter);
                    if (!count) continue;
                    nodes[i].boardings += count;
                    nodes[j].alightings += count;
                    loads[i] += count;
                    loads[j] -= count;
                }
            }
            for (const node of nodes) node.value = node.boardings + node.alightings;
        } else if (flow === "from") {
            const row = data[route[selected].code];
            let total = 0;
            for (let j = selected + 1; j < route.length; j++) {
                const count = getVolumeCount(row?.[route[j].code]?.[day], filter);
                nodes[j].value = count;
                total += count;
                loads[selected] += count;
                loads[j] -= count;
            }
            nodes[selected].boardings = nodes[selected].value = total;
            if (total) for (let j = selected + 1; j < route.length; j++) nodes[j].share = nodes[j].value / total;
        } else {
            let total = 0;
            for (let i = 0; i < selected; i++) {
                const count = getVolumeCount(data[route[i].code]?.[route[selected].code]?.[day], filter);
                nodes[i].value = count;
                total += count;
                loads[i] += count;
                loads[selected] -= count;
            }
            nodes[selected].alightings = nodes[selected].value = total;
            if (total) for (let i = 0; i < selected; i++) nodes[i].share = nodes[i].value / total;
        }
    }
    for (let i = 1; i < loads.length; i++) loads[i] += loads[i - 1];
    const percent = Boolean(!focused && capacity);
    const cap = percent ? getVolumeCount(capacity![day], { day: filter.day, hour: filter.hour }) : 0;
    const segments: VolumeSegment[] = route.slice(0, -1).map((stop, i) => ({
        from: stop.code, to: route[i + 1].code, fromName: stop.name, toName: route[i + 1].name,
        coordinates: paths[i] ?? [stop.coordinates, route[i + 1].coordinates],
        forward: loads[i], backward: 0, value: loads[i], ...(percent ? { pct: toPercent(loads[i], cap) } : {}),
    }));
    return finalizeVolumes("bus", filter, percent, focused ? selected : null, focused ? nodes[selected] : undefined, flow, nodes, segments);
}



export function buildNodeVolume(
    mode: Mode, anchor: NodeRef,
    data: VolumeData | undefined, meta: Record<string, VolumeMeta> | undefined, filter: VolumeFilter, flow: Flow
): NodeVolume {
    const day = filter.weekday ? 0 : 1, board = Array<number>(24).fill(0), alight = Array<number>(24).fill(0), peers: VolumeNode[] = [];
    const add = (target: number[], counts: number[] | undefined) => {
        for (let i = 1; i < (counts?.length ?? 0); i++) target[counts![0] + i - 1] += counts![i];
    };
    const push = (code: string, count: number, out: boolean) => {
        const info = meta?.[code];
        peers.push({
            id: code, code, codes: info?.codes, name: info?.name ?? code, coordinates: info?.coordinates ?? [],
            boardings: out ? 0 : count, alightings: out ? count : 0, value: count,
        });
    };
    let boardings = 0, alightings = 0;
    if (data) {
        for (const [dest, pair] of Object.entries(data[anchor.code] ?? {})) {
            if (dest === anchor.code) continue;
            add(board, pair[day]);
            const count = getVolumeCount(pair[day], filter);
            boardings += count;
            if (flow === "from" && count > 0) push(dest, count, true);
        }
        for (const [origin, entries] of Object.entries(data)) {
            if (origin === anchor.code || !entries[anchor.code]) continue;
            add(alight, entries[anchor.code][day]);
            const count = getVolumeCount(entries[anchor.code][day], filter);
            alightings += count;
            if (flow === "to" && count > 0) push(origin, count, false);
        }
    }
    const total = flow === "from" ? boardings : alightings;
    peers.sort((a, b) => b.value - a.value);
    if (total) for (const peer of peers) peer.share = peer.value / total;
    const head: VolumeNode = {
        id: anchor.code, code: anchor.code, codes: anchor.codes, name: anchor.name,
        coordinates: anchor.coordinates ?? meta?.[anchor.code]?.coordinates ?? [], boardings, alightings, value: total,
    };
    return {
        ...finalizeVolumes(mode, filter, false, anchor.code, head, flow, [head, ...peers], []),
        hourly: [board.map(v => Math.round(v / filter.days)), alight.map(v => Math.round(v / filter.days))],
    };
}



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
                        coordinates: buildArc(origin.coordinates, d.coordinates), value: count,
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
                        coordinates: buildArc(o.coordinates, dest.coordinates), value: count,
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

const buildVolumeOrder = (lines: Record<string, FeatureCollection>, first: string) => {
    const keys = Object.keys(trainLines);
    return (first === "ALL" ? keys : [first, ...keys.filter(id => id !== first)]).map(id => lines[id]);
};

const buildVolumeStations = (line: string, first: string) => {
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

const buildVolumeNodes = (input: FeatureCollection | (FeatureCollection | undefined)[] | undefined) => {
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
    const codes = (a: string, b: string) => buildVolumeStations(a, b).map(row => row.code.split(" ")[0]);
    const nodes = (a: string, b: string) => buildVolumeNodes(a === "ALL" ? buildVolumeOrder(lines, b) : lines[a]);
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

export function buildTrainOffsets(visits: VolumeVisit[], clocks: Record<string, [VolumeClock, VolumeClock]>, day: 0 | 1) {
    if (!visits.length) return null;
    let wait = 0, first = -Infinity, previous = 0;
    const result: { edge: string; offset: number; first: number }[] = [];
    for (const visit of visits) {
        const clock = clocks[visit.edge]?.[day];
        if (!clock || !Number.isFinite(clock.first)) return null;
        if (visit.board) wait += clock.wait;
        const offset = visit.offset + wait;
        first = Math.max(clock.first, first + offset - previous);
        result.push({ edge: visit.edge, offset, first });
        previous = offset;
    }
    return { visits: result, last: clocks[visits[0].edge][day].last };
}

export function addTrainVolume(hours: number[], hour: number, count: number, visit: { offset: number; first: number }, last: number) {
    const start = hour * 3600 + visit.offset + (last >= 86400 && hour * 3600 <= last - 86400 ? 86400 : 0);
    const bucket = Math.floor(Math.max(start, visit.first) / 3600), share = Math.min(count, count * ((bucket + 1) * 3600 - start) / 3600);
    hours[bucket % 24] += share;
    if (share < count) hours[(bucket + 1) % 24] += count - share;
}
