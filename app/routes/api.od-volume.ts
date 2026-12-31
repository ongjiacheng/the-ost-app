import { slugifyStation } from "../lib/format";
import { trainLines, trainStations } from "../lib/train";
import { fetchJson } from "../server/storage";
import { estimateBusVolume, estimateTrainVolume } from "../server/volume";

import type { FeatureCollection, Point, Position } from "geojson";
import type { VolumeMapType, VolumeModeType, VolumePeriodsType } from "../types";
import type { Route } from "./+types/api.od-volume";

type Meta = { codes?: string; name: string; coordinates: Position };

function mergeVolumes(a: number[] | undefined, b: number[]) {
    if (!b.length) return a ?? [];
    if (!a?.length) return b;
    const start = Math.min(a[0], b[0]), end = Math.max(a[0] + a.length - 1, b[0] + b.length - 1), out = Array(end - start).fill(0);
    for (let i = 1; i < a.length; i++) out[a[0] - start + i - 1] += a[i];
    for (let i = 1; i < b.length; i++) out[b[0] - start + i - 1] += b[i];
    return [start, ...out];
}

export async function loader({ request }: Route.LoaderArgs) {
    const params = new URL(request.url).searchParams, mode: VolumeModeType = params.get("Mode") === "train" ? "train" : "bus";
    const periods = (await fetchJson<VolumePeriodsType>("pv/periods.json", { optional: true, cache: "no-store" }))?.[mode] ?? [];
    const requested = (params.get("Period") ?? "").trim(), period = /^\d{6}$/.test(requested) ? requested : (periods.at(-1) ?? "");
    const data: VolumeMapType = {};
    if (!period) return { periods, period, data };
    const focus = params.getAll("Node").map(code => code.trim()).filter(Boolean);
    const digits = ["0", "1", "2", "3", "4", "5", "6", "7", "8", "9"];
    if (mode === "bus" && focus.length) {
        const code = focus.find(item => /^\d{5}$/.test(item));
        if (!code) return { periods, period, data, nodes: {} as Record<string, Meta> };
        const tiles = [...new Set([...digits.map(d => `${code[0]}-${d}`), ...digits.map(d => `${d}-${code[0]}`)])];
        const [shards, map] = await Promise.all([
            Promise.all(tiles.map(tile => fetchJson<VolumeMapType>(`pv/bus/${period}/${tile}.json`, { optional: true }))),
            fetchJson<FeatureCollection<Point, { code: string; name: string }>>("bus.geojson", { optional: true }),
        ]);
        for (const shard of shards) {
            if (!shard) continue;
            if (shard[code]) for (const [dest, pair] of Object.entries(shard[code])) if (dest !== code) (data[code] ??= {})[dest] = pair;
            for (const [origin, entries] of Object.entries(shard)) {
                if (origin !== code && entries[code]) (data[origin] ??= {})[code] = entries[code];
            }
        }
        const used = new Set([code, ...Object.keys(data), ...Object.keys(data[code] ?? {})]), nodes: Record<string, Meta> = {};
        for (const { properties, geometry } of map?.features ?? []) {
            if (used.has(properties.code)) nodes[properties.code] = { name: properties.name, coordinates: geometry.coordinates };
        }
        return { periods, period, data, nodes };
    }
    if (mode === "train" && focus.length) {
        const canon = new Map<string, { id: string; codes: string; name: string }>();
        for (const rows of trainStations.values()) {
            const ids = [...new Set(rows.flatMap(row => row.code.split(" ")))];
            const info = { id: ids[0], codes: ids.join(" "), name: rows[0].english };
            for (const id of ids) canon.set(id, info);
        }
        const anchor = focus.map(code => canon.get(code)).find(Boolean);
        if (!anchor) return { periods, period, data, nodes: {} as Record<string, Meta> };
        const [all, maps] = await Promise.all([
            fetchJson<VolumeMapType>(`pv/train/${period}.json`, { optional: true }),
            Promise.all(Object.keys(trainLines).map(id => fetchJson<FeatureCollection>(`map/${id}.geojson`, { optional: true }))),
        ]);
        if (all) {
            const resolve = (key: string) => canon.get(key) ?? key.split(/[-/]/).map(code => canon.get(code)).find(Boolean);
            for (const [origin, entries] of Object.entries(all)) {
                const from = resolve(origin)?.id;
                if (!from) continue;
                for (const [dest, pair] of Object.entries(entries)) {
                    const to = resolve(dest)?.id;
                    if (!to || from === to || (from !== anchor.id && to !== anchor.id)) continue;
                    const cur = data[from]?.[to];
                    (data[from] ??= {})[to] = cur ? [mergeVolumes(cur[0], pair[0]), mergeVolumes(cur[1], pair[1])] : pair;
                }
            }
        }
        const used = new Set([anchor.id, ...Object.keys(data), ...Object.keys(data[anchor.id] ?? {})]), nodes: Record<string, Meta> = {};
        for (const map of maps) {
            for (const { properties, geometry } of map?.features ?? []) {
                if (geometry.type !== "Point") continue;
                const row = trainStations.get(slugifyStation(String(properties?.["name:en"] ?? properties?.name ?? "")))?.[0];
                const info = row ? canon.get(row.code.split(" ")[0]) : undefined;
                if (info && used.has(info.id) && !nodes[info.id]) {
                    nodes[info.id] = { codes: info.codes, name: info.name, coordinates: geometry.coordinates };
                }
            }
        }
        return { periods, period, data, nodes };
    }
    const origins = [...new Set(params.getAll("Origin").map(code => code.trim()).filter(Boolean))];
    const dests = new Set(params.getAll("Destination").map(code => code.trim()).filter(Boolean));
    if (mode === "bus") {
        const service = (params.get("Service") ?? "").trim(), dir = Number(params.get("Direction"));
        const directed = Boolean(service && (dir === 1 || dir === 2));
        const olist = params.getAll("Origin").map(code => code.trim()).filter(code => /^\d{5}$/.test(code));
        const dlist = params.getAll("Destination").map(code => code.trim()).filter(code => /^\d{5}$/.test(code));
        const oset = new Set(olist), dset = new Set(dlist), tiles = new Set<string>();
        if (directed && olist.length && olist.length === dlist.length) {
            for (let i = 0; i < olist.length; i++) for (let j = i; j < dlist.length; j++) tiles.add(`${olist[i][0]}-${dlist[j][0]}`);
        } else if (oset.size || dset.size) {
            const from = oset.size ? [...new Set([...oset].map(code => code[0]))] : digits;
            const to = dset.size ? [...new Set([...dset].map(code => code[0]))] : digits;
            for (const o of from) for (const d of to) tiles.add(`${o}-${d}`);
        }
        const shards = await Promise.all([...tiles].map(tile => fetchJson<VolumeMapType>(`pv/bus/${period}/${tile}.json`, { optional: true })));
        for (const shard of shards) {
            if (!shard) continue;
            for (const [origin, entries] of Object.entries(shard)) {
                if (oset.size && !oset.has(origin)) continue;
                for (const [dest, pair] of Object.entries(entries)) if (!dset.size || dset.has(dest)) (data[origin] ??= {})[dest] = pair;
            }
        }
        const result = directed ? await estimateBusVolume(service, dir, data) : undefined;
        return { periods, period, data, weighted: result?.weighted, capacity: result?.capacity };
    }
    const all = await fetchJson<VolumeMapType>(`pv/train/${period}.json`, { optional: true });
    if (all) {
        const wanted = new Set(origins);
        const resolve = (key: string, set: Set<string>) =>
            !set.size ? key : set.has(key) ? key : key.split(/[-/]/).find(code => set.has(code));
        for (const [origin, entries] of Object.entries(all)) {
            const from = resolve(origin, wanted);
            if (!from) continue;
            for (const [dest, pair] of Object.entries(entries)) {
                const to = resolve(dest, dests);
                if (!to) continue;
                const cur = data[from]?.[to];
                (data[from] ??= {})[to] = cur ? [mergeVolumes(cur[0], pair[0]), mergeVolumes(cur[1], pair[1])] : pair;
            }
        }
    }
    const line = (params.get("Line") ?? "").trim().toUpperCase();
    const routed = all && line ? await estimateTrainVolume(line, all) : undefined;
    return { periods, period, data, segments: routed?.segments, capacity: routed?.capacity };
}
