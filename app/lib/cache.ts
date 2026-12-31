import type { TrainCrowdType } from "../types";

type Crowd = Record<string, TrainCrowdType>;

const client = typeof window !== "undefined", store = new Map<string, { data: unknown; until: number }>();

export const CROWD_TTL = 600_000;
export const GTFS_TTL = 50 * 60_000;

export function getCache<T>(key: string) {
    if (!client) return;
    const hit = store.get(key);
    if (!hit || hit.until <= Date.now()) { store.delete(key); return; }
    return hit.data as T;
}

export function setCache<T>(key: string, data: T, ttl = Infinity, keep = false) {
    if (client && (!keep || getCache(key) === undefined)) store.set(key, { data, until: Date.now() + ttl });
    return data;
}

export async function loadCache<T>(key: string, load: () => Promise<T>, ttl = Infinity) {
    return getCache<T>(key) ?? setCache(key, await load(), ttl);
}

export function clearCache(prefix = "") {
    if (client) for (const key of store.keys()) if (key.startsWith(prefix)) store.delete(key);
}

export async function fetchTrainCrowd(lines: string[], signal?: AbortSignal): Promise<Crowd> {
    const out: Crowd = {}, missing: string[] = [];
    for (const line of lines) {
        const hit = getCache<Crowd>(`crowd:${line}`);
        if (hit) Object.assign(out, hit); else missing.push(line);
    }
    if (!missing.length) return out;
    const response = await fetch(`/api/train-crowd?${new URLSearchParams(missing.map(line => ["Line", line]))}`, { signal });
    if (!response.ok) return out;
    const data: Crowd = await response.json();
    for (const line of missing) setCache(`crowd:${line}`, data, CROWD_TTL - Date.now() % CROWD_TTL);
    return { ...out, ...data };
}
