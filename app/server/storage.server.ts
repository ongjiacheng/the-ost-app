import type { Storage } from "@google-cloud/storage";

export const base = "https://storage.googleapis.com/the-ost-app";
export type Bucket = ReturnType<Storage["bucket"]>;

const limit = 128 * 1024 * 1024;
const cache = new Map<string, { data: unknown; until: number; size: number }>();
const pending = new Map<string, Promise<unknown>>();
let bytes = 0;

export function dropCache(path: string) {
    const key = path.startsWith("/") ? path : `/${path}`, hit = cache.get(key);
    if (!hit) return;
    cache.delete(key);
    bytes -= hit.size;
}

function store(path: string, data: unknown, size: number, ttl: number) {
    dropCache(path);
    if (size > limit) return;
    while (bytes + size > limit) {
        const oldest = cache.keys().next().value;
        if (!oldest) break;
        dropCache(oldest);
    }
    cache.set(path, { data, until: Date.now() + ttl, size });
    bytes += size;
}

export async function fetchJson<T>(
    path: string, options?: { optional?: boolean; cache?: RequestCache; notFound?: string; error?: string }
): Promise<T | null> {
    path = path.startsWith("/") ? path : `/${path}`;
    const bypass = options?.cache === "no-store";
    if (!bypass) {
        const hit = cache.get(path);
        if (hit) {
            if (hit.until > Date.now() && (hit.data !== null || options?.optional)) {
                cache.delete(path);
                cache.set(path, hit);
                return hit.data as T | null;
            }
            if (hit.until <= Date.now()) dropCache(path);
        }
        const active = pending.get(path);
        if (active) {
            const data = await active as T | null;
            if (data !== null || options?.optional) return data;
        }
    }
    const load = (async () => {
        try {
            const response = await fetch(`${base}${path}`, {
                headers: { accept: "application/json" }, ...(options?.cache ? { cache: options.cache } : {}),
            });
            if (!response.ok) {
                if (options?.optional) {
                    if (!bypass && response.status === 404) store(path, null, 64, 600_000);
                    return null;
                }
                throw new Response(
                    response.status === 404 && options?.notFound ? options.notFound : (options?.error ?? `Failed to fetch ${path}`),
                    { status: response.status }
                );
            }
            const text = await response.text(), data = JSON.parse(text) as T;
            if (!bypass) store(path, data, text.length * 2, path.startsWith("/pv/") ? 86_400_000 : 3_600_000);
            return data;
        } catch (error) {
            if (options?.optional) return null;
            throw error;
        }
    })();
    if (bypass) return load;
    pending.set(path, load);
    try { return await load; } finally { pending.delete(path); }
}

export async function saveJson(
    bucket: Bucket, path: string, data: unknown, options?: { resumable?: boolean; contentType?: string; cacheControl?: string }
) {
    await bucket.file(path).save(JSON.stringify(data), {
        gzip: true, ...(options?.resumable !== undefined ? { resumable: options.resumable } : {}),
        metadata: { ...(options?.contentType ? { contentType: options.contentType } : {}), cacheControl: options?.cacheControl ?? "no-cache" },
    });
    dropCache(path);
}

export async function saveText(bucket: Bucket, path: string, content: string, type = "text/plain") {
    await bucket.file(path).save(content, { gzip: true, metadata: { contentType: type, cacheControl: "no-cache" } });
    dropCache(path);
}
