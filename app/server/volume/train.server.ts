import type { FeatureCollection } from "geojson";
import stations from "../../assets/stations.json";
import { slugifyStation } from "../../lib/format";
import { getDayType, getSgtMidnight } from "../../lib/time";
import { resolveStation, separateStations, trainLines, type TrainSchedule, getActiveServices } from "../../lib/train";
import {
    trimVolumeHours, type NodeQuery, type TrainQuery, type VolumeData, type VolumeMeta, type VolumeResult,
} from "../../lib/volume";
import { fetchJson } from "../storage.server";
import { FALLBACK, WAIT, logit } from "./model.server";

type VolumeClock = { first: number; last: number; wait: number };
type VolumeVisit = { edge: string; offset: number; board: boolean };

function buildTrainOffsets(visits: VolumeVisit[], clocks: Record<string, [VolumeClock, VolumeClock]>, day: 0 | 1) {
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

function addTrainVolume(hours: number[], hour: number, count: number, visit: { offset: number; first: number }, last: number) {
    const start = hour * 3600 + visit.offset + (last >= 86400 && hour * 3600 <= last - 86400 ? 86400 : 0);
    const bucket = Math.floor(Math.max(start, visit.first) / 3600), share = Math.min(count, count * ((bucket + 1) * 3600 - start) / 3600);
    hours[bucket % 24] += share;
    if (share < count) hours[(bucket + 1) % 24] += count - share;
}

const GAP = 600;
const PATHS = 3;
const XFER = { fast: 120, normal: 240, slow: 360 };
const FAST = new Set(["EW13", "NS25", "EW14", "NS26", "EW24", "NS1", "EW4", "CG", "CE1", "DT16"]);
const TRAINCAP: Record<string, number> = {
    EWL: 1500, NSL: 1500, NEL: 1500, TEL: 1000, CCL: 750, DTL: 750, BPLRT: 175, SKLRT: 175, PGLRT: 175,
};

type Edge = { from: number; to: number; cost: number; ride: boolean };
type Graph = {
    nodes: string[];
    ids: Map<string, number>;
    edges: Edge[];
    dist: Float32Array[];
    prev: Int16Array[];
    ride: Uint8Array[];
    group: Map<string, string[]>;
    freqs: Record<string, [number[], number[]]>;
    clocks: Record<string, [VolumeClock, VolumeClock]>;
    caps: Record<string, Record<string, [number[], number[]]>>;
    volumes: WeakMap<VolumeData, Record<string, [number[], number[]]>>;
};
let cached: { sources: (TrainSchedule | null)[]; day: number; graph: Graph } | undefined;

type Path = { cost: number; sig: string; visits: VolumeVisit[] };

function mergeVolumes(a: number[] | undefined, b: number[]) {
    if (!b.length) return a ?? [];
    if (!a?.length) return b;
    const start = Math.min(a[0], b[0]), end = Math.max(a[0] + a.length - 1, b[0] + b.length - 1), out = Array(end - start).fill(0);
    for (let i = 1; i < a.length; i++) out[a[0] - start + i - 1] += a[i];
    for (let i = 1; i < b.length; i++) out[b[0] - start + i - 1] += b[i];
    return [start, ...out];
}

export async function loadTrainVolume(query: NodeQuery | TrainQuery, period: string): Promise<VolumeResult<NodeQuery | TrainQuery>> {
    const data: VolumeData = {};
    const add = (from: string, to: string, pair: [number[], number[]]) => {
        const cur = data[from]?.[to];
        (data[from] ??= {})[to] = cur ? [mergeVolumes(cur[0], pair[0]), mergeVolumes(cur[1], pair[1])] : pair;
    };
    if ("node" in query) {
        const nodes: Record<string, VolumeMeta> = {}, anchor = query.node.map(resolveStation).find(Boolean);
        if (!anchor) return { data, nodes };
        const [all, maps] = await Promise.all([
            fetchJson<VolumeData>(`pv/train/${period}.json`, { optional: true }),
            Promise.all(Object.keys(trainLines).map(id => fetchJson<FeatureCollection>(`map/${id}.geojson`, { optional: true }))),
        ]);
        for (const [origin, entries] of Object.entries(all ?? {})) {
            const from = resolveStation(origin)?.id;
            if (!from) continue;
            for (const [dest, pair] of Object.entries(entries)) {
                const to = resolveStation(dest)?.id;
                if (to && from !== to && (from === anchor.id || to === anchor.id)) add(from, to, pair);
            }
        }
        const used = new Set([anchor.id, ...Object.keys(data), ...Object.keys(data[anchor.id] ?? {})]);
        for (const map of maps) {
            for (const { properties, geometry } of map?.features ?? []) {
                if (geometry.type !== "Point") continue;
                const info = resolveStation(slugifyStation(String(properties?.["name:en"] ?? properties?.name ?? "")));
                if (info && used.has(info.id) && !nodes[info.id]) {
                    nodes[info.id] = { codes: info.codes, name: info.name, coordinates: geometry.coordinates };
                }
            }
        }
        return { data, nodes };
    }
    const all = await fetchJson<VolumeData>(`pv/train/${period}.json`, { optional: true });
    if (all) {
        const wanted = new Set(query.origins);
        const dests = new Set(query.dests);
        const resolve = (key: string, set: Set<string>) =>
            !set.size ? key : set.has(key) ? key : key.split(/[-/]/).find(code => set.has(code));
        for (const [origin, entries] of Object.entries(all)) {
            const from = resolve(origin, wanted);
            if (!from) continue;
            for (const [dest, pair] of Object.entries(entries)) {
                const to = resolve(dest, dests);
                if (to) add(from, to, pair);
            }
        }
    }
    const { line } = query;
    const routed = all && line ? await estimateTrainVolume(line, all) : undefined;
    return { data, segments: routed?.segments, capacity: routed?.capacity };
}

function dijkstra(adj: Edge[][], start: number) {
    const n = adj.length, dist = new Float32Array(n).fill(Infinity), prev = new Int16Array(n).fill(-1), ride = new Uint8Array(n);
    const heap: [number, number][] = [[0, start]];
    dist[start] = 0;
    while (heap.length) {
        const top = heap[0], last = heap.pop()!;
        if (heap.length) {
            heap[0] = last;
            let i = 0;
            while (true) {
                const l = i * 2 + 1, k = l + 1;
                let best = i;
                if (l < heap.length && heap[l][0] < heap[best][0]) best = l;
                if (k < heap.length && heap[k][0] < heap[best][0]) best = k;
                if (best === i) break;
                [heap[i], heap[best]] = [heap[best], heap[i]];
                i = best;
            }
        }
        const [du, u] = top;
        if (du > dist[u]) continue;
        for (const edge of adj[u]) {
            const next = du + edge.cost;
            if (next >= dist[edge.to]) continue;
            dist[edge.to] = next;
            prev[edge.to] = u;
            ride[edge.to] = edge.ride ? 1 : 0;
            heap.push([next, edge.to]);
            let i = heap.length - 1;
            while (i > 0) {
                const par = (i - 1) >> 1;
                if (heap[par][0] <= heap[i][0]) break;
                [heap[par], heap[i]] = [heap[i], heap[par]];
                i = par;
            }
        }
    }
    return { dist, prev, ride };
}

function getTrainFreqs(schedule: TrainSchedule) {
    const now = Date.now() / 1000;
    const end = Object.values(schedule.calendar).map(c => c.end).filter(Boolean).sort().at(-1);
    const anchor = end ? Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6, 8)) / 1000 - 28800 : now;
    const pick = (match: (day: string) => boolean) => {
        for (const base of [now, anchor]) {
            for (let offset = 0; offset < 14; offset++) {
                const midnight = getSgtMidnight(base, base === now ? offset : -offset);
                if (!match(getDayType(midnight * 1000))) continue;
                const active = getActiveServices(schedule.calendar, midnight);
                if (active.size) return active;
            }
        }
        return new Set<string>();
    };
    const groups = [[pick(d => d === "WD")], [pick(d => d === "SAT"), pick(d => d === "SUN")]].map(list => list.filter(s => s.size));
    const freqs: Record<string, [number[], number[]]> = {}, clocks: Record<string, [VolumeClock, VolumeClock]> = {};
    for (const d of [0, 1] as const) {
        if (!groups[d].length) continue;
        const share = 1 / groups[d].length;
        for (const active of groups[d]) {
            for (const [, service, index, base] of schedule.runs) {
                if (!active.has(service)) continue;
                const [, stops] = schedule.patterns[index];
                for (let i = 1; i < stops.length; i++) {
                    const key = `${stops[i - 1][0]}-${stops[i][0]}`;
                    const time = base + stops[i - 1][2], h = Math.floor(((time % 86400) + 86400) % 86400 / 3600);
                    const clock = (clocks[key] ??= [
                        { first: Infinity, last: -Infinity, wait: 0 }, { first: Infinity, last: -Infinity, wait: 0 },
                    ])[d];
                    clock.first = Math.min(clock.first, time);
                    clock.last = Math.max(clock.last, time);
                    (freqs[key] ??= [Array(24).fill(0), Array(24).fill(0)])[d][h] += share;
                }
            }
        }
    }
    for (const [key, pair] of Object.entries(freqs)) {
        for (const d of [0, 1] as const) {
            const hours = pair[d].filter(v => v > 0);
            clocks[key][d].wait = hours.length ? WAIT * 60 * hours.length / hours.reduce((a, b) => a + b, 0) : 0;
        }
    }
    return { freqs, clocks };
}

async function loadTrainGraph(): Promise<Graph> {
    const sources = await Promise.all(Object.keys(trainLines).map(line => fetchJson<TrainSchedule>(`train/${line}.json`, { optional: true })));
    const day = getSgtMidnight(Date.now() / 1000);
    if (cached?.day === day && sources.every((source, index) => source === cached!.sources[index])) return cached.graph;
    const times = new Map<string, number[]>(), freqs: Record<string, [number[], number[]]> = {};
    const clocks: Record<string, [VolumeClock, VolumeClock]> = {};
    const caps: Record<string, Record<string, [number[], number[]]>> = {};
    const nodes: string[] = [], ids = new Map<string, number>();
    const id = (code: string) => ids.get(code) ?? (ids.set(code, nodes.length), nodes.push(code) - 1);
    const raw: { from: string; to: string; cost: number; ride: boolean }[] = [];
    Object.keys(trainLines).forEach((line, index) => {
        const schedule = sources[index];
        if (!schedule) return;
        const list = getTrainFreqs(schedule), cap = TRAINCAP[line] ?? 1000;
        Object.assign(freqs, list.freqs);
        Object.assign(clocks, list.clocks);
        caps[line] = Object.fromEntries(Object.entries(list.freqs).map(([edge, pair]) => [
            edge, [trimVolumeHours(pair[0].map(v => v * cap)), trimVolumeHours(pair[1].map(v => v * cap))],
        ]));
        for (const [, stops] of schedule.patterns) {
            for (let i = 1; i < stops.length; i++) {
                const dt = stops[i][1] - stops[i - 1][1];
                if (dt <= 0) continue;
                const key = `${stops[i - 1][0]}-${stops[i][0]}`;
                (times.get(key) ?? times.set(key, []).get(key)!).push(dt);
            }
        }
    });
    for (const [key, list] of times) {
        const [a, b] = key.split("-"), sorted = [...list].sort((x, y) => x - y), mid = sorted.length >> 1;
        id(a); id(b);
        raw.push({ from: a, to: b, cost: sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2, ride: true });
    }
    const names = new Map<string, Set<string>>();
    for (const group of stations) {
        for (const station of group.stations) {
            const set = names.get(station.english) ?? names.set(station.english, new Set()).get(station.english)!;
            for (const code of station.code.split(" ")) set.add(code);
        }
    }
    const group = new Map<string, string[]>();
    for (const set of names.values()) {
        const codes = [...set];
        for (const a of codes) {
            group.set(a, codes);
            for (const b of codes) {
                if (a === b) continue;
                id(a); id(b);
                const cost = separateStations.has(a) && separateStations.has(b) ? XFER.slow
                    : FAST.has(a) && FAST.has(b) ? XFER.fast : XFER.normal;
                raw.push({ from: a, to: b, cost, ride: false });
            }
        }
    }
    const n = nodes.length, adj: Edge[][] = Array.from({ length: n }, () => []), edges: Edge[] = [];
    for (const item of raw) {
        const edge = { from: id(item.from), to: id(item.to), cost: item.cost, ride: item.ride };
        adj[edge.from].push(edge);
        edges.push(edge);
    }
    const dist: Float32Array[] = [], prev: Int16Array[] = [], ride: Uint8Array[] = [];
    for (let s = 0; s < n; s++) {
        const res = dijkstra(adj, s);
        dist.push(res.dist); prev.push(res.prev); ride.push(res.ride);
    }
    const graph = { nodes, ids, edges, dist, prev, ride, group, freqs, clocks, caps, volumes: new WeakMap() };
    cached = { sources, day, graph };
    return graph;
}

function buildTrainPath(graph: Graph, s: number, t: number) {
    const nodes: number[] = [t], rides: boolean[] = [];
    let cur = t;
    while (cur !== s) {
        const p = graph.prev[s][cur];
        if (p < 0) return null;
        rides.push(Boolean(graph.ride[s][cur]));
        nodes.push(p);
        cur = p;
    }
    nodes.reverse();
    rides.reverse();
    const visits: VolumeVisit[] = [];
    for (let i = 0; i < rides.length; i++) {
        if (!rides[i]) continue;
        const edge = `${graph.nodes[nodes[i]]}-${graph.nodes[nodes[i + 1]]}`;
        visits.push({ edge, offset: graph.dist[s][nodes[i]], board: !i || !rides[i - 1] });
    }
    return { nodes, visits, startRide: Boolean(rides[0]), endRide: Boolean(rides.at(-1)) };
}

function getTrainRoutes(graph: Graph, origin: string, dest: string): Path[] {
    const expand = (raw: string) => [...new Set(raw.split(/[-/]/).flatMap(c => graph.group.get(c) ?? [c]))]
        .map(c => graph.ids.get(c)).filter((v): v is number => v !== undefined);
    const starts = expand(origin), ends = expand(dest);
    if (!starts.length || !ends.length || starts.some(s => ends.includes(s))) return [];
    let best = Infinity, bs = -1, bt = -1;
    for (const s of starts) {
        for (const t of ends) {
            if (graph.dist[s][t] < best) { best = graph.dist[s][t]; bs = s; bt = t; }
        }
    }
    const first = Number.isFinite(best) ? buildTrainPath(graph, bs, bt) : null;
    if (!first || !first.visits.length) return [];
    const n = graph.nodes.length, used = new Set<number>();
    for (let i = 1; i < first.nodes.length; i++) used.add(first.nodes[i - 1] * n + first.nodes[i]);
    const found: Path[] = [{ cost: best, sig: first.visits.map(v => v.edge).join(","), visits: first.visits }];
    let limit = best + GAP;
    const keep = (cost: number, visits: VolumeVisit[]) => {
        if (!visits.length || cost > limit) return;
        const sig = visits.map(v => v.edge).join(","), prev = found.find(r => r.sig === sig);
        if (prev) {
            if (cost < prev.cost) { prev.cost = cost; prev.visits = visits; found.sort((a, b) => a.cost - b.cost); }
        } else {
            found.push({ cost, sig, visits });
            found.sort((a, b) => a.cost - b.cost);
            if (found.length > PATHS) found.pop();
        }
        if (found.length === PATHS) limit = Math.min(limit, found[PATHS - 1].cost);
    };
    for (const s of starts) {
        for (const t of ends) {
            const cost = graph.dist[s][t];
            if ((s === bs && t === bt) || cost > limit) continue;
            const alt = buildTrainPath(graph, s, t);
            if (alt) keep(cost, alt.visits);
        }
    }
    for (const edge of graph.edges) {
        if (used.has(edge.from * n + edge.to)) continue;
        for (const s of starts) {
            const du = graph.dist[s][edge.from];
            if (du + edge.cost > limit) continue;
            for (const t of ends) {
                const cost = du + edge.cost + graph.dist[edge.to][t];
                if (cost > limit) continue;
                const a = buildTrainPath(graph, s, edge.from), b = buildTrainPath(graph, edge.to, t);
                if (!a || !b) continue;
                const seen = new Set(a.nodes);
                if (b.nodes.some(node => seen.has(node))) continue;
                const mid = `${graph.nodes[edge.from]}-${graph.nodes[edge.to]}`;
                const visits = [
                    ...a.visits,
                    ...(edge.ride ? [{ edge: mid, offset: du, board: !a.endRide }] : []),
                    ...b.visits.map((v, i) => ({
                        ...v, offset: du + edge.cost + v.offset, board: v.board && (i > 0 || !edge.ride || !b.startRide),
                    })),
                ];
                keep(cost, visits);
            }
        }
    }
    return found;
}

async function estimateTrainVolume(line: string, all: VolumeData) {
    const graph = await loadTrainGraph();
    let segments = graph.volumes.get(all);
    if (!segments) {
        segments = buildTrainSegments(graph, all);
        graph.volumes.set(all, segments);
    }
    const prefixes = new Set(trainLines[line]?.prefixes ?? []);
    return {
        segments: line === "ALL" ? segments : Object.fromEntries(Object.entries(segments)
            .filter(([edge]) => edge.split("-").every(code => prefixes.has(code.slice(0, 2))))),
        capacity: line === "ALL" ? Object.assign({}, ...Object.values(graph.caps)) : (graph.caps[line] ?? {}),
    };
}

function buildTrainSegments(graph: Graph, all: VolumeData) {
    const raw: Record<string, [number[], number[]]> = {};
    for (const [origin, dests] of Object.entries(all)) {
        for (const [dest, pair] of Object.entries(dests)) {
            const routes = getTrainRoutes(graph, origin, dest);
            if (!routes.length) continue;
            const legs = routes.map(r => r.visits.filter(v => v.board).map(v => v.edge));
            for (const d of [0, 1] as const) {
                const list = pair[d];
                if (!list.length) continue;
                const plans = routes.map(r => buildTrainOffsets(r.visits, graph.clocks, d));
                for (let i = 1; i < list.length; i++) {
                    const h = list[0] + i - 1, count = list[i];
                    if (!count) continue;
                    let shares: number[];
                    if (routes.length === 1) shares = [1];
                    else {
                        const items = routes.map((r, j) => {
                            const first = graph.freqs[legs[j][0]]?.[d]?.[h] ?? 0;
                            const wait = legs[j].reduce((s, e) => s + WAIT / (graph.freqs[e]?.[d]?.[h] || 60 / FALLBACK), 0);
                            return { time: plans[j] ? r.cost / 60 + wait : Infinity, freq: plans[j] ? first : 0 };
                        });
                        shares = logit(items.some(c => c.freq > 0) ? items : items.map(c => ({ ...c, freq: Number(Number.isFinite(c.time)) })));
                    }
                    for (let r = 0; r < routes.length; r++) {
                        const plan = plans[r];
                        if (!shares[r] || !plan) continue;
                        for (const visit of plan.visits) {
                            addTrainVolume(
                                (raw[visit.edge] ??= [Array(24).fill(0), Array(24).fill(0)])[d], h, count * shares[r], visit, plan.last
                            );
                        }
                    }
                }
            }
        }
    }
    const segments: Record<string, [number[], number[]]> = {};
    for (const [edge, pair] of Object.entries(raw)) segments[edge] = [trimVolumeHours(pair[0]), trimVolumeHours(pair[1])];
    return segments;
}
