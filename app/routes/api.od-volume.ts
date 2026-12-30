import { fetchJson } from "../server/storage";
import { estimateBusVolume, estimateTrainVolume } from "../server/volume";

import type { VolumeMapType, VolumeModeType, VolumePeriodsType } from "../types";
import type { Route } from "./+types/api.od-volume";

const cache = new Map<string, Promise<VolumeMapType | null>>();

function mergeVolumes(a: number[] | undefined, b: number[]) {
    if (!b.length) return a ?? [];
    if (!a?.length) return b;
    const start = Math.min(a[0], b[0]), end = Math.max(a[0] + a.length - 1, b[0] + b.length - 1), out = Array(end - start).fill(0);
    for (let i = 1; i < a.length; i++) out[a[0] - start + i - 1] += a[i];
    for (let i = 1; i < b.length; i++) out[b[0] - start + i - 1] += b[i];
    return [start, ...out];
}

function loadVolume(path: string): Promise<VolumeMapType | null> {
    const cached = cache.get(path);
    if (cached) { cache.delete(path); cache.set(path, cached); return cached; }
    const promise = fetchJson<VolumeMapType>(path, { optional: true }).then(
        data => { if (!data) cache.delete(path); return data; },
        error => { cache.delete(path); throw error; }
    );
    if (cache.size >= 120) cache.delete(cache.keys().next().value!);
    cache.set(path, promise);
    return promise;
}

export async function loader({ request }: Route.LoaderArgs) {
    const params = new URL(request.url).searchParams, mode: VolumeModeType = params.get("Mode") === "train" ? "train" : "bus";
    const periods = (await fetchJson<VolumePeriodsType>("pv/periods.json", { optional: true, cache: "no-store" }))?.[mode] ?? [];
    const requested = (params.get("Period") ?? "").trim(), period = /^\d{6}$/.test(requested) ? requested : (periods.at(-1) ?? "");
    const data: VolumeMapType = {};
    if (!period) return { periods, period, data };
    const origins = [...new Set(params.getAll("Origin").map(code => code.trim()).filter(Boolean))];
    const dests = new Set(params.getAll("Destination").map(code => code.trim()).filter(Boolean));
    if (mode === "bus") {
        const valid = origins.filter(code => /^\d{5}$/.test(code)), prefixes = [...new Set(valid.map(code => code.slice(0, 2)))];
        const shards = new Map(await Promise.all(
            prefixes.map(async prefix => [prefix, await loadVolume(`pv/bus/${period}/${prefix}.json`)] as const)
        ));
        for (const origin of valid) {
            const entries = shards.get(origin.slice(0, 2))?.[origin];
            if (!entries) continue;
            for (const [dest, pair] of Object.entries(entries)) if (dests.has(dest)) (data[origin] ??= {})[dest] = pair;
        }
        const service = (params.get("Service") ?? "").trim(), dir = Number(params.get("Direction"));
        const result = service && (dir === 1 || dir === 2) ? await estimateBusVolume(service, dir, data) : undefined;
        return { periods, period, data, weighted: result?.weighted, capacity: result?.capacity };
    }
    const all = await loadVolume(`pv/train/${period}.json`);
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
    const routed = all && line ? await estimateTrainVolume(period, line, all) : undefined;
    return { periods, period, data, segments: routed?.segments, capacity: routed?.capacity };
}
