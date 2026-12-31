import { Storage } from "@google-cloud/storage";

import { buildBusRoutes, buildStopIndexes } from "../server/pipelines/bus-routes";
import { buildBusHyperlapse, buildYouTubePlaylists } from "../server/pipelines/hyperlapse";
import { buildVolumes, uploadVolumes } from "../server/pipelines/od-volume";
import { buildMap } from "../server/pipelines/osm-map";
import { buildSiteIndex } from "../server/pipelines/site-index";
import { buildTrainSchedules } from "../server/pipelines/train-schedules";
import { base, dropCache, saveJson, type Bucket } from "../server/storage";

import type { Route } from "./+types/api.update";

type Job = { status: string; listeners: Set<(chunk: string) => void> };

const jobs = new Map<string, Job>();

const handlers: Record<string, (bucket: Bucket, emit: (message: string) => void, download: (url: string) => void) => Promise<string>> = {
    sitemap: async (bucket, emit) => { await buildSiteIndex(bucket, emit); return "Updated sitemap."; },
    hyperlapse: async (bucket, emit) => { await buildBusHyperlapse(bucket, emit); return "Updated bus hyperlapses."; },
    playlists: async (bucket, emit) => { await buildYouTubePlaylists(bucket, emit); return "Updated YouTube playlists."; },
    "map-bus": async (bucket, emit) => { await buildMap(bucket, 1152539, emit); return "Updated bus map."; },
    "map-train": async (bucket, emit) => { await buildMap(bucket, 3149676, emit); return "Updated train map."; },
    train: async (bucket, emit, download) => { await buildTrainSchedules(bucket, emit, download); return "Updated train schedule."; },
    bus: async (bucket, emit) => { await buildBusRoutes(bucket, emit); return "Updated bus routes."; },
    index: async (bucket, emit) => { await buildStopIndexes(bucket, emit); return "Updated indexes."; },
    "pv-bus": (bucket, emit, download) => buildVolumes(bucket, "bus", emit, download),
    "pv-train": (bucket, emit, download) => buildVolumes(bucket, "train", emit, download),
};

async function recordUpdate(bucket: Bucket, key: string) {
    let data: Record<string, string>;
    try { const [raw] = await bucket.file("updated.json").download(); data = JSON.parse(raw.toString()); } catch { data = {}; }
    data[key] = new Date().toISOString();
    await saveJson(bucket, "updated.json", data);
}

function streamJob(bucket: Bucket, key: string, run: (emit: (message: string) => void, download: (url: string) => void) => Promise<string>) {
    let job = jobs.get(key);
    if (!job) {
        job = { status: "Starting...", listeners: new Set() };
        jobs.set(key, job);
        const current = job;
        const send = (payload: Record<string, unknown>) => {
            const chunk = `data: ${JSON.stringify(payload)}\n\n`;
            for (const listener of current.listeners) listener(chunk);
        };
        void (async () => {
            try {
                const message = await run(
                    status => { current.status = status; send({ status }); },
                    download => { current.status = "Exporting..."; send({ status: "Exporting...", download }); }
                );
                await recordUpdate(bucket, key);
                current.status = message;
                send({ done: true, status: message });
            } catch (error) { send({ error: error instanceof Error ? error.message : String(error) }); }
            finally { jobs.delete(key); }
        })();
    }
    const active = job, encoder = new TextEncoder();
    let listener: ((chunk: string) => void) | undefined;
    const stream = new ReadableStream({
        start(controller) {
            listener = chunk => {
                try {
                    controller.enqueue(encoder.encode(chunk));
                    if (chunk.includes('"done":true') || chunk.includes('"error":')) controller.close();
                } catch { if (listener) active.listeners.delete(listener); }
            };
            active.listeners.add(listener);
            listener(`data: ${JSON.stringify({ status: active.status })}\n\n`);
        },
        cancel() { if (listener) active.listeners.delete(listener); },
    });
    return new Response(stream, { headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache", Connection: "keep-alive" } });
}

export async function action({ request }: Route.ActionArgs) {
    const path = new URL(request.url).pathname;
    if (path === "/sitemap.txt" || path === "/index.json") {
        if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
        const response = await fetch(`${base}${path}`);
        return new Response(request.method === "HEAD" ? null : response.body, {
            status: response.status,
            headers: { "Content-Type": path === "/index.json" ? "application/json" : "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
        });
    }
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const form = await request.formData();
    if (form.get("secret") !== process.env.DATACALLER_SECRET) return new Response("Invalid password.", { status: 401 });
    const bucket = new Storage().bucket("the-ost-app"), update = String(form.get("update") ?? "");
    if (update.startsWith("upload-")) {
        const files = form.getAll("file").filter((item): item is File => item instanceof File);
        if (update === "upload-timecodes") {
            if (!files.length || !files.every(file => /^\d+[A-Za-z]?_[12]\.json$/.test(file.name))) {
                return new Response("Invalid timecode upload.", { status: 400 });
            }
            return streamJob(bucket, update, async emit => {
                let done = 0;
                emit(`Uploading (0/${files.length})...`);
                await Promise.all(files.map(async file => {
                    const target = `timecodes/${file.name}`;
                    await bucket.file(target)
                        .save(Buffer.from(await file.arrayBuffer()), { gzip: true, metadata: { cacheControl: "no-cache" } });
                    dropCache(target);
                    emit(`Uploading (${++done}/${files.length})...`);
                }));
                return files.length === 1 ? `Uploaded ${files[0].name} to timecodes.` : `Uploaded ${files.length} timecode files.`;
            });
        }
        if (update === "upload-bikethrough") {
            if (!files.length || !files.every(file => /^(?:bikethrough\.geojson|(?!bikethrough\.json$)[a-z0-9'-]+\.json)$/.test(file.name))) {
                return new Response("Invalid bikethrough upload.", { status: 400 });
            }
            return streamJob(bucket, update, async emit => {
                let done = 0;
                emit(`Uploading (0/${files.length})...`);
                for (let i = 0; i < files.length; i += 50) {
                    await Promise.all(files.slice(i, i + 50).map(async file => {
                        const geo = file.name === "bikethrough.geojson", target = geo ? file.name : `bikethrough/${file.name}`;
                        await bucket.file(target).save(Buffer.from(await file.arrayBuffer()), {
                            gzip: true, resumable: false,
                            metadata: { contentType: geo ? "application/geo+json" : "application/json", cacheControl: "no-cache" },
                        });
                        dropCache(target);
                        emit(`Uploading (${++done}/${files.length})...`);
                    }));
                }
                return files.length === 1 ? `Uploaded ${files[0].name}.` : `Uploaded ${files.length} bikethrough files.`;
            });
        }
        if (update === "upload-pv") {
            if (!files.length || !files.every(file => /^origin_destination_(bus|train)_\d{6}\.csv$/i.test(file.name))) {
                return new Response("Invalid passenger volume upload.", { status: 400 });
            }
            return streamJob(bucket, update, emit => uploadVolumes(bucket, files, emit));
        }
    }
    if (!handlers[update]) return new Response("Invalid update type.", { status: 400 });
    return streamJob(bucket, update, (emit, download) => handlers[update](bucket, emit, download));
}

export { action as loader };
