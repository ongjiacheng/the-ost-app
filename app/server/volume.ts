import stations from "../assets/stations.json";
import { estimateBusDuration } from "../lib/bus";
import { getActiveServices, getSgtMidnight } from "../lib/time";
import { separateStations, trainLines } from "../lib/train";
import { fetchJson } from "./storage";

import type { BusRouteType, BusServiceType, BusStopType, TrainScheduleType, VolumeMapType } from "../types";

const GAP = 600;
const FALLBACK = 15;
const BUSCAP = 100;
const WAIT = 30;
const ROLLOVER = 3;
const XFER = { fast: 120, normal: 240, separate: 360 };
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
    caps: Record<string, Record<string, [number[], number[]]>>;
};
type Route = { edges: string[]; share: number };

let rail: Promise<Graph> | null = null;
const paths = new Map<string, Route[]>();
const segs = new Map<string, Record<string, [number[], number[]]>>();
const buses = new Map<string, Promise<BusRouteType | null>>();

function median(list: number[]) {
    if (!list.length) return 0;
    const sorted = [...list].sort((a, b) => a - b), mid = sorted.length >> 1;
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function loadBus(code: string) {
    const hit = buses.get(code);
    if (hit) { buses.delete(code); buses.set(code, hit); return hit; }
    const req = fetchJson<BusRouteType>(`bus/${code}.json`, { optional: true }).then(
        data => { if (!data) buses.delete(code); return data; },
        error => { buses.delete(code); throw error; }
    );
    if (buses.size >= 400) buses.delete(buses.keys().next().value!);
    buses.set(code, req);
    return req;
}

function trimHours(hours: number[]) {
    const start = hours.findIndex(v => v > 0);
    return start === -1 ? [] : [start, ...hours.slice(start, hours.findLastIndex(v => v > 0) + 1).map(v => Math.round(v * 100) / 100)];
}

function lineCapacity(line: string, schedule: TrainScheduleType) {
    const cap = TRAINCAP[line] ?? 1000, now = Date.now() / 1000;
    const end = Object.values(schedule.calendar).map(c => c.end).filter(Boolean).sort().at(-1);
    const anchor = end ? Date.UTC(+end.slice(0, 4), +end.slice(4, 6) - 1, +end.slice(6, 8)) / 1000 - 28800 : now;
    const pick = (weekend: boolean) => {
        for (const base of [now, anchor]) {
            for (let offset = 0; offset < 14; offset++) {
                const midnight = getSgtMidnight(base, base === now ? offset : -offset);
                const dow = new Date((midnight + 28800) * 1000).getUTCDay();
                if ((dow === 0 || dow === 6) !== weekend) continue;
                const active = getActiveServices(schedule.calendar, midnight);
                if (active.size) return active;
            }
        }
        return new Set<string>();
    };
    const sets = [pick(false), pick(true)];
    const raw: Record<string, [number[], number[]]> = {};
    for (const d of [0, 1] as const) {
        for (const [, service, index, base] of schedule.runs) {
            if (!sets[d].has(service)) continue;
            const [, stops] = schedule.patterns[index];
            for (let i = 1; i < stops.length; i++) {
                const key = `${stops[i - 1][0]}-${stops[i][0]}`;
                const h = Math.floor((((base + stops[i - 1][2]) % 86400) + 86400) % 86400 / 3600);
                (raw[key] ??= [Array(24).fill(0), Array(24).fill(0)])[d][h] += cap;
            }
        }
    }
    const out: Record<string, [number[], number[]]> = {};
    for (const [edge, pair] of Object.entries(raw)) out[edge] = [trimHours(pair[0]), trimHours(pair[1])];
    return out;
}

function loadGraph(): Promise<Graph> {
    if (rail) return rail;
    rail = (async () => {
        const times = new Map<string, number[]>(), caps: Record<string, Record<string, [number[], number[]]>> = {};
        const nodes: string[] = [], ids = new Map<string, number>();
        const id = (code: string) => ids.get(code) ?? (ids.set(code, nodes.length), nodes.push(code) - 1);
        const raw: { from: string; to: string; cost: number; ride: boolean }[] = [];
        await Promise.all(Object.keys(trainLines).map(async line => {
            const schedule = await fetchJson<TrainScheduleType>(`train/${line}.json`, { optional: true });
            if (!schedule) return;
            caps[line] = lineCapacity(line, schedule);
            for (const [, stops] of schedule.patterns) {
                for (let i = 1; i < stops.length; i++) {
                    const dt = stops[i][1] - stops[i - 1][1];
                    if (dt <= 0) continue;
                    const key = `${stops[i - 1][0]}-${stops[i][0]}`;
                    (times.get(key) ?? times.set(key, []).get(key)!).push(dt);
                }
            }
        }));
        for (const [key, list] of times) {
            const [a, b] = key.split("-");
            id(a); id(b);
            raw.push({ from: a, to: b, cost: median(list), ride: true });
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
                    const cost = separateStations.has(a) && separateStations.has(b) ? XFER.separate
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
            const d = new Float32Array(n).fill(Infinity), p = new Int16Array(n).fill(-1), r = new Uint8Array(n);
            const heap: [number, number][] = [[0, s]];
            d[s] = 0;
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
                if (du > d[u]) continue;
                for (const edge of adj[u]) {
                    const next = du + edge.cost;
                    if (next >= d[edge.to]) continue;
                    d[edge.to] = next;
                    p[edge.to] = u;
                    r[edge.to] = edge.ride ? 1 : 0;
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
            dist.push(d); prev.push(p); ride.push(r);
        }
        return { nodes, ids, edges, dist, prev, ride, group, caps };
    })().catch(error => { rail = null; throw error; });
    return rail;
}

function buildPath(graph: Graph, s: number, t: number) {
    const nodes: number[] = [t], edges: string[] = [];
    let cur = t;
    while (cur !== s) {
        const p = graph.prev[s][cur];
        if (p < 0) return null;
        if (graph.ride[s][cur]) edges.push(`${graph.nodes[p]}-${graph.nodes[cur]}`);
        nodes.push(p);
        cur = p;
    }
    return { nodes: nodes.reverse(), edges: edges.reverse() };
}

function getRoutes(graph: Graph, origin: string, dest: string): Route[] {
    const key = `${origin}|${dest}`;
    const hit = paths.get(key);
    if (hit) return hit;
    const expand = (raw: string) => [...new Set(raw.split(/[-/]/).flatMap(c => graph.group.get(c) ?? [c]))]
        .map(c => graph.ids.get(c)).filter((v): v is number => v !== undefined);
    const starts = expand(origin), ends = expand(dest);
    if (!starts.length || !ends.length || starts.some(s => ends.includes(s))) { paths.set(key, []); return []; }
    let best = Infinity, bs = -1, bt = -1;
    for (const s of starts) {
        for (const t of ends) {
            if (graph.dist[s][t] < best) { best = graph.dist[s][t]; bs = s; bt = t; }
        }
    }
    const first = Number.isFinite(best) ? buildPath(graph, bs, bt) : null;
    if (!first) { paths.set(key, []); return []; }
    const n = graph.nodes.length, sig = first.edges.join(","), used = new Set<number>();
    for (let i = 1; i < first.nodes.length; i++) used.add(first.nodes[i - 1] * n + first.nodes[i]);
    let second: { cost: number; edges: string[] } | null = null, limit = best + GAP;
    for (const s of starts) {
        for (const t of ends) {
            const cost = graph.dist[s][t];
            if ((s === bs && t === bt) || cost > limit || (second && cost >= second.cost)) continue;
            const alt = buildPath(graph, s, t);
            if (alt && alt.edges.join(",") !== sig) { second = { cost, edges: alt.edges }; limit = cost; }
        }
    }
    for (const edge of graph.edges) {
        if (used.has(edge.from * n + edge.to)) continue;
        for (const s of starts) {
            const du = graph.dist[s][edge.from];
            if (du + edge.cost > limit) continue;
            for (const t of ends) {
                const cost = du + edge.cost + graph.dist[edge.to][t];
                if (cost > limit || (second && cost >= second.cost)) continue;
                const a = buildPath(graph, s, edge.from), b = buildPath(graph, edge.to, t);
                if (!a || !b) continue;
                const seen = new Set(a.nodes);
                if (b.nodes.some(node => seen.has(node))) continue;
                const combined = [...a.edges, ...(edge.ride ? [`${graph.nodes[edge.from]}-${graph.nodes[edge.to]}`] : []), ...b.edges];
                if (combined.join(",") !== sig) { second = { cost, edges: combined }; limit = cost; }
            }
        }
    }
    let routes: Route[];
    if (second) {
        const share = 0.5 * (1 - (second.cost - best) / GAP);
        routes = share > 0 ? [{ edges: first.edges, share: 1 - share }, { edges: second.edges, share }] : [{ edges: first.edges, share: 1 }];
    } else routes = [{ edges: first.edges, share: 1 }];
    paths.set(key, routes);
    return routes;
}

export async function computeTrainSegments(period: string, line: string, all: VolumeMapType) {
    const graph = await loadGraph();
    const key = `${period}|${line}`, whole = line === "ALL";
    let segments = segs.get(key);
    if (!segments) {
        const prefixes = whole ? null : new Set(trainLines[line]?.prefixes ?? []);
        const raw: Record<string, [number[], number[]]> = {};
        for (const [origin, dests] of Object.entries(all)) {
            for (const [dest, pair] of Object.entries(dests)) {
                const routes = getRoutes(graph, origin, dest);
                if (!routes.length) continue;
                for (const route of routes) {
                    const edges = prefixes ? route.edges.filter(e => {
                        const [a, b] = e.split("-");
                        return prefixes.has(a.slice(0, 2)) && prefixes.has(b.slice(0, 2));
                    }) : route.edges;
                    for (const edge of edges) {
                        const acc = raw[edge] ??= [Array(24).fill(0), Array(24).fill(0)];
                        for (const d of [0, 1] as const) {
                            const list = pair[d];
                            if (!list.length) continue;
                            for (let i = 1; i < list.length; i++) acc[d][list[0] + i - 1] += list[i] * route.share;
                        }
                    }
                }
            }
        }
        segments = {};
        for (const [edge, pair] of Object.entries(raw)) segments[edge] = [trimHours(pair[0]), trimHours(pair[1])];
        if (segs.size >= 60) segs.delete(segs.keys().next().value!);
        segs.set(key, segments);
    }
    const capacity = whole ? Object.assign({}, ...Object.values(graph.caps)) : (graph.caps[line] ?? {});
    return { segments, capacity };
}

function parseClock(clock?: string) {
    const value = clock?.replace(":", "") ?? "";
    if (!/^\d{4}$/.test(value)) return null;
    const h = Number(value.slice(0, 2)), m = Number(value.slice(2));
    return ((h + 24 - ROLLOVER) % 24) * 60 + m;
}

function activeMinutes(stop: BusStopType, hour: number, weekday: boolean): { span: number; both: boolean } | null {
    const slot = ((hour + 24 - ROLLOVER) % 24) * 60;
    const pairs = weekday
        ? [[stop.WD_FirstBus, stop.WD_LastBus]]
        : [[stop.SAT_FirstBus, stop.SAT_LastBus], [stop.SUN_FirstBus, stop.SUN_LastBus]];
    const hits = pairs.flatMap(([first, last]) => {
        const a = parseClock(first), b = parseClock(last);
        if (a === null || b === null || slot + 59 < a || slot > b) return [];
        const both = a >= slot && b < slot + 60;
        return [{ span: Math.min(b, slot + 60) - Math.max(a, slot), both }];
    });
    if (!hits.length) return null;
    return { span: hits.reduce((s, x) => s + x.span, 0) / hits.length, both: hits.every(x => x.both) };
}

function bandFreq(service: BusServiceType, stop: BusStopType, hour: number, weekday: boolean) {
    const win = activeMinutes(stop, hour, weekday);
    if (!win) return 0;
    const headway = (field: "AM_Peak_Freq" | "AM_Offpeak_Freq" | "PM_Peak_Freq" | "PM_Offpeak_Freq") => {
        const nums = (service[field]?.match(/\d+/g) ?? []).map(Number).filter(n => n > 0);
        return nums.length ? (Math.min(...nums) + Math.max(...nums)) / 2 : FALLBACK;
    };
    const rate = !weekday ? (hour >= 6 && hour <= 16 ? 60 / headway("AM_Offpeak_Freq") : 60 / headway("PM_Offpeak_Freq"))
        : hour === 6 ? 0.5 * 60 / headway("PM_Offpeak_Freq") + 0.5 * 60 / headway("AM_Peak_Freq")
            : hour === 7 ? 60 / headway("AM_Peak_Freq")
                : hour === 8 ? 0.5 * 60 / headway("AM_Peak_Freq") + 0.5 * 60 / headway("AM_Offpeak_Freq")
                    : hour >= 9 && hour <= 16 ? 60 / headway("AM_Offpeak_Freq")
                        : hour === 17 || hour === 18 ? 60 / headway("PM_Peak_Freq") : 60 / headway("PM_Offpeak_Freq");
    if (win.span >= 60) return rate;
    const trips = win.span * rate / 60;
    return win.both ? trips + 1 : Math.min(rate, Math.max(1, trips));
}

export async function weightBusVolume(code: string, direction: number, raw: VolumeMapType) {
    const target = await loadBus(code);
    const svc = target?.services.find(s => s.Direction === direction);
    if (!target || !svc) return { weighted: raw, capacity: undefined };
    const route = target.stops.filter(s => s.Direction === direction).sort((a, b) => a.StopSequence - b.StopSequence);
    if (route.length < 2) return { weighted: raw, capacity: undefined };
    const alts = new Set<string>([code]);
    for (const stop of route) {
        for (let i = 0; i < stop.AltSvcNo.length; i++) alts.add(`${stop.AltSvcNo[i]}${stop.AltSvcSuffix[i]}`);
    }
    const loaded = (await Promise.all([...alts].map(async id => [id, await loadBus(id)] as const)))
        .filter((entry): entry is [string, BusRouteType] => Boolean(entry[1]));

    type Candidate = { id: string; service: BusServiceType; stops: Map<string, BusStopType[]> };
    const candidates: Candidate[] = [];
    for (const [id, bus] of loaded) {
        for (const service of bus.services) {
            const stops = new Map<string, BusStopType[]>();
            for (const stop of bus.stops) {
                if (stop.Direction !== service.Direction) continue;
                (stops.get(stop.BusStopCode) ?? stops.set(stop.BusStopCode, []).get(stop.BusStopCode)!).push(stop);
            }
            candidates.push({ id: `${id}:${service.Direction}`, service, stops });
        }
    }
    const self = `${code}:${direction}`, weighted: VolumeMapType = {};
    for (const [origin, dests] of Object.entries(raw)) {
        for (const [dest, pair] of Object.entries(dests)) {
            const matches: { id: string; service: BusServiceType; stop: BusStopType; time: number }[] = [];
            for (const cand of candidates) {
                const olist = cand.stops.get(origin), dlist = cand.stops.get(dest);
                if (!olist || !dlist) continue;
                let best: { stop: BusStopType; dist: number; stops: number } | null = null;
                for (const o of olist) {
                    for (const d of dlist) {
                        if (d.StopSequence <= o.StopSequence) continue;
                        const dist = d.Distance - o.Distance;
                        if (dist < 0) continue;
                        if (!best || dist < best.dist) best = { stop: o, dist, stops: d.StopSequence - o.StopSequence };
                    }
                }
                if (best) matches.push({ id: cand.id, service: cand.service, stop: best.stop, time: estimateBusDuration(best.stops, best.dist) });
            }
            if (!matches.some(m => m.id === self)) { (weighted[origin] ??= {})[dest] = pair; continue; }
            const out: [number[], number[]] = [[], []];
            for (const d of [0, 1] as const) {
                const list = pair[d];
                if (!list.length) continue;
                const hours = Array<number>(24).fill(0);
                for (let i = 1; i < list.length; i++) {
                    const h = list[0] + i - 1, count = list[i];
                    if (!count) continue;
                    const active = matches
                        .map(m => ({ id: m.id, time: m.time, freq: bandFreq(m.service, m.stop, h, d === 0) }))
                        .filter(m => m.freq > 0)
                        .sort((a, b) => a.time - b.time);
                    let sum = 0, weighted = 0, own = 0;
                    for (const m of active) {
                        if (sum > 0 && m.time >= (WAIT + weighted) / sum) break;
                        sum += m.freq;
                        weighted += m.freq * m.time;
                        if (m.id === self) own = m.freq;
                    }
                    if (sum > 0 && own > 0) hours[h] = count * own / sum;
                }
                out[d] = trimHours(hours);
            }
            (weighted[origin] ??= {})[dest] = out;
        }
    }
    const cap: [number[], number[]] = [Array(24).fill(0), Array(24).fill(0)];
    for (const d of [0, 1] as const) {
        for (let h = 0; h < 24; h++) {
            const freq = Math.max(0, ...route.map(s => bandFreq(svc, s, h, d === 0)));
            if (freq > 0) cap[d][h] = freq * BUSCAP;
        }
    }
    return { weighted, capacity: [trimHours(cap[0]), trimHours(cap[1])] as [number[], number[]] };
}
