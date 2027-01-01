const client = typeof window !== "undefined", store = new Map<string, { data: unknown; until: number }>();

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
