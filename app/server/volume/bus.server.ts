import type { FeatureCollection, Point } from "geojson";
import { estimateBusDuration } from "../../lib/bus/calls";
import { trimVolumeHours } from "../../lib/volume/counts";
import { fetchJson } from "../storage.server";
import { FALLBACK, WAIT, logit } from "./model.server";
import type { BusRoute, BusService, BusStop } from "../../lib/bus/types";
import type { BusQuery, NodeQuery, VolumeData, VolumeMeta, VolumeResult } from "../../lib/volume/types";

const BUSCAP = 100;
const ROLLOVER = 3;
const digits = [..."0123456789"];

export async function loadBusVolume(query: NodeQuery | BusQuery, period: string): Promise<VolumeResult<NodeQuery | BusQuery>> {
    const data: VolumeData = {};
    if ("node" in query) {
        const code = query.node.find(item => /^\d{5}$/.test(item)), nodes: Record<string, VolumeMeta> = {};
        if (!code) return { data, nodes };
        const tiles = [...new Set([...digits.map(d => `${code[0]}-${d}`), ...digits.map(d => `${d}-${code[0]}`)])];
        const [shards, map] = await Promise.all([
            Promise.all(tiles.map(tile => fetchJson<VolumeData>(`pv/bus/${period}/${tile}.json`, { optional: true }))),
            fetchJson<FeatureCollection<Point, { code: string; name: string }>>("bus.geojson", { optional: true }),
        ]);
        for (const shard of shards) {
            if (!shard) continue;
            for (const [dest, pair] of Object.entries(shard[code] ?? {})) if (dest !== code) (data[code] ??= {})[dest] = pair;
            for (const [origin, entries] of Object.entries(shard)) if (origin !== code && entries[code]) (data[origin] ??= {})[code] = entries[code];
        }
        const used = new Set([code, ...Object.keys(data), ...Object.keys(data[code] ?? {})]);
        for (const { properties, geometry } of map?.features ?? []) {
            if (used.has(properties.code)) nodes[properties.code] = { name: properties.name, coordinates: geometry.coordinates };
        }
        return { data, nodes };
    }
    const { service, direction: dir, origins: olist, dests: dlist } = query;
    const directed = Boolean(service && (dir === 1 || dir === 2));
    const oset = new Set(olist), dset = new Set(dlist), tiles = new Set<string>();
    if (directed && olist.length && olist.length === dlist.length) {
        for (let i = 0; i < olist.length; i++) for (let j = i; j < dlist.length; j++) tiles.add(`${olist[i][0]}-${dlist[j][0]}`);
    } else if (oset.size || dset.size) {
        const from = oset.size ? [...new Set([...oset].map(code => code[0]))] : digits;
        const to = dset.size ? [...new Set([...dset].map(code => code[0]))] : digits;
        for (const o of from) for (const d of to) tiles.add(`${o}-${d}`);
    }
    const shards = await Promise.all([...tiles].map(tile => fetchJson<VolumeData>(`pv/bus/${period}/${tile}.json`, { optional: true })));
    for (const shard of shards) {
        for (const [origin, entries] of Object.entries(shard ?? {})) {
            if (oset.size && !oset.has(origin)) continue;
            for (const [dest, pair] of Object.entries(entries)) if (!dset.size || dset.has(dest)) (data[origin] ??= {})[dest] = pair;
        }
    }
    const result = directed ? await estimateBusVolume(service, dir, data) : undefined;
    return { data, weighted: result?.weighted, capacity: result?.capacity };
}

function getBusFreq(service: BusService, stop: BusStop, hour: number, weekday: boolean) {
    const slot = ((hour + 24 - ROLLOVER) % 24) * 60;
    const clock = (raw?: string) => {
        const value = raw?.replace(":", "") ?? "";
        return /^\d{4}$/.test(value) ? ((Number(value.slice(0, 2)) + 24 - ROLLOVER) % 24) * 60 + Number(value.slice(2)) : null;
    };
    const pairs = weekday
        ? [[stop.WD_FirstBus, stop.WD_LastBus]]
        : [[stop.SAT_FirstBus, stop.SAT_LastBus], [stop.SUN_FirstBus, stop.SUN_LastBus]];
    const hits = pairs.flatMap(([first, last]) => {
        const a = clock(first), b = clock(last);
        if (a === null || b === null || slot + 59 < a || slot > b) return [];
        return [{ span: Math.min(b, slot + 60) - Math.max(a, slot), both: a >= slot && b < slot + 60 }];
    });
    if (!hits.length) return 0;
    const span = hits.reduce((s, x) => s + x.span, 0) / pairs.length;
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
    if (span >= 60) return rate;
    const trips = span * rate / 60;
    return hits.every(x => x.both) ? trips + 1 : Math.min(rate, Math.max(1, trips));
}

async function estimateBusVolume(code: string, direction: number, raw: VolumeData) {
    const target = await fetchJson<BusRoute>(`bus/${code}.json`, { optional: true });
    const svc = target?.services.find(s => s.Direction === direction);
    if (!target || !svc) return { weighted: raw, capacity: undefined };
    const route = target.stops.filter(s => s.Direction === direction).sort((a, b) => a.StopSequence - b.StopSequence);
    if (route.length < 2) return { weighted: raw, capacity: undefined };
    const alts = new Set<string>([code]);
    for (const stop of route) {
        for (let i = 0; i < stop.AltSvcNo.length; i++) alts.add(`${stop.AltSvcNo[i]}${stop.AltSvcSuffix[i]}`);
    }
    const loaded = (await Promise.all([...alts].map(async id => [id, await fetchJson<BusRoute>(`bus/${id}.json`, { optional: true })] as const)))
        .filter((entry): entry is [string, BusRoute] => Boolean(entry[1]));

    const freqs = new WeakMap<BusStop, [number[], number[]]>();
    const frequency = (service: BusService, stop: BusStop) => {
        let pair = freqs.get(stop);
        if (!pair) {
            pair = [
                Array.from({ length: 24 }, (_, hour) => getBusFreq(service, stop, hour, true)),
                Array.from({ length: 24 }, (_, hour) => getBusFreq(service, stop, hour, false)),
            ];
            freqs.set(stop, pair);
        }
        return pair;
    };
    type Candidate = { id: string; service: BusService; stops: Map<string, BusStop[]> };
    const candidates: Candidate[] = [];
    for (const [id, bus] of loaded) {
        for (const service of bus.services) {
            const stops = new Map<string, BusStop[]>();
            for (const stop of bus.stops) {
                if (stop.Direction !== service.Direction) continue;
                (stops.get(stop.BusStopCode) ?? stops.set(stop.BusStopCode, []).get(stop.BusStopCode)!).push(stop);
            }
            candidates.push({ id: `${id}:${service.Direction}`, service, stops });
        }
    }
    const self = `${code}:${direction}`, weighted: VolumeData = {};
    for (const [origin, dests] of Object.entries(raw)) {
        for (const [dest, pair] of Object.entries(dests)) {
            const matches: { id: string; freqs: [number[], number[]]; time: number }[] = [];
            for (const cand of candidates) {
                const olist = cand.stops.get(origin), dlist = cand.stops.get(dest);
                if (!olist || !dlist) continue;
                let best: { stop: BusStop; dist: number; stops: number } | null = null;
                for (const o of olist) {
                    for (const d of dlist) {
                        if (d.StopSequence <= o.StopSequence) continue;
                        const dist = d.Distance - o.Distance;
                        if (dist < 0) continue;
                        if (!best || dist < best.dist) best = { stop: o, dist, stops: d.StopSequence - o.StopSequence };
                    }
                }
                if (best) matches.push({
                    id: cand.id, freqs: frequency(cand.service, best.stop), time: estimateBusDuration(best.stops, best.dist),
                });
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
                        .map(m => {
                            const freq = m.freqs[d][h];
                            return { id: m.id, freq, time: m.time + (freq > 0 ? WAIT / freq : 0) };
                        })
                        .filter(m => m.freq > 0);
                    const index = active.findIndex(m => m.id === self);
                    if (index !== -1) hours[h] = count * logit(active)[index];
                }
                out[d] = trimVolumeHours(hours);
            }
            (weighted[origin] ??= {})[dest] = out;
        }
    }
    const cap: [number[], number[]] = [Array(24).fill(0), Array(24).fill(0)];
    for (const stop of route) {
        const pair = frequency(svc, stop);
        for (const d of [0, 1] as const) for (let h = 0; h < 24; h++) cap[d][h] = Math.max(cap[d][h], pair[d][h] * BUSCAP);
    }
    return { weighted, capacity: [trimVolumeHours(cap[0]), trimVolumeHours(cap[1])] as [number[], number[]] };
}
