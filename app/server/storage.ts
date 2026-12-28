import type { Storage } from "@google-cloud/storage";

export const base = "https://storage.googleapis.com/the-ost-app";

export type Bucket = ReturnType<Storage["bucket"]>;

export async function fetchJson<T>(
    path: string,
    options?: { optional?: boolean; cache?: RequestCache; notFound?: string; error?: string }
): Promise<T | null> {
    path = path.startsWith("/") ? path : `/${path}`;
    try {
        const response = await fetch(`${base}${path}`, {
            headers: { accept: "application/json" },
            ...(options?.cache ? { cache: options.cache } : {}),
        });
        if (!response.ok) {
            if (options?.optional) return null;
            throw new Response(
                response.status === 404 && options?.notFound
                    ? options.notFound
                    : (options?.error ?? `Failed to fetch ${path}`),
                { status: response.status }
            );
        }
        return await response.json() as T;
    } catch (error) {
        if (options?.optional) return null;
        throw error;
    }
}

export async function saveJson(
    bucket: Bucket,
    path: string,
    data: unknown,
    options?: { resumable?: boolean; contentType?: string }
) {
    return bucket.file(path).save(JSON.stringify(data), {
        gzip: true,
        ...(options?.resumable !== undefined ? { resumable: options.resumable } : {}),
        metadata: {
            ...(options?.contentType ? { contentType: options.contentType } : {}),
            cacheControl: "no-cache",
        },
    });
}

export async function saveText(
    bucket: Bucket,
    path: string,
    content: string,
    contentType = "text/plain"
) {
    return bucket.file(path).save(content, {
        gzip: true,
        metadata: {
            contentType,
            cacheControl: "no-cache",
        },
    });
}
