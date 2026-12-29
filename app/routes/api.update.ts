import { Storage } from "@google-cloud/storage";

import { buildBusRoutes, buildStopIndexes } from "../server/pipelines/bus-routes";
import { buildBusHyperlapse, buildYouTubePlaylists } from "../server/pipelines/hyperlapse";
import { buildMap } from "../server/pipelines/osm-map";
import { buildSiteIndex } from "../server/pipelines/site-index";
import { buildTrainSchedules } from "../server/pipelines/train-schedules";
import { base, saveJson, type Bucket } from "../server/storage";

import type { Route } from "./+types/api.update";

type Job = {
    status: string;
    listeners: Set<(chunk: string) => void>;
};

const jobs = new Map<string, Job>();

const handlers: Record<string, (bucket: Bucket, emit: (message: string) => void) => Promise<string>> = {
    sitemap: async (bucket, emit) => {
        await buildSiteIndex(bucket, emit);
        return "Updated sitemap.";
    },
    hyperlapse: async (bucket, emit) => {
        await buildBusHyperlapse(bucket, emit);
        return "Updated bus hyperlapses.";
    },
    playlists: async (bucket, emit) => {
        await buildYouTubePlaylists(bucket, emit);
        return "Updated YouTube playlists.";
    },
    "map-bus": async (bucket, emit) => {
        await buildMap(bucket, 1152539, emit);
        return "Updated bus map.";
    },
    "map-rail": async (bucket, emit) => {
        await buildMap(bucket, 3149676, emit);
        return "Updated rail map.";
    },
    train: async (bucket, emit) => {
        await buildTrainSchedules(bucket, emit);
        return "Updated rail schedule.";
    },
    bus: async (bucket, emit) => {
        await buildBusRoutes(bucket, emit);
        return "Updated bus routes.";
    },
    index: async (bucket, emit) => {
        await buildStopIndexes(bucket, emit);
        return "Updated indexes.";
    },
};

async function record(bucket: Bucket, key: string) {
    let data: Record<string, string>;
    try {
        const [raw] = await bucket.file("updated.json").download();
        data = JSON.parse(raw.toString());
    } catch {
        data = {};
    }
    data[key] = new Date().toISOString();
    await saveJson(bucket, "updated.json", data);
}

export async function action({ request }: Route.ActionArgs) {
    const path = new URL(request.url).pathname;
    if (path === "/sitemap.txt" || path === "/index.json") {
        if (request.method !== "GET" && request.method !== "HEAD") {
            return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
        }
        const response = await fetch(`${base}${path}`);
        return new Response(request.method === "HEAD" ? null : response.body, {
            status: response.status,
            headers: {
                "Content-Type": path === "/index.json" ? "application/json" : "text/plain; charset=utf-8",
                "Cache-Control": "no-cache",
            },
        });
    }
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const form = await request.formData();
    if (form.get("secret") !== process.env.DATACALLER_SECRET) return new Response("Invalid password.", { status: 401 });

    const bucket = new Storage().bucket("the-ost-app");
    const update = String(form.get("update") ?? "");
    if (update === "upload-timecodes") {
        const file = form.get("file");
        if (!(file instanceof File) || !/^\d+[A-Za-z]?_[12]\.json$/.test(file.name)) {
            return "Invalid timecode upload.";
        }
        await bucket.file(`timecodes/${file.name}`).save(Buffer.from(await file.arrayBuffer()), {
            gzip: true,
            metadata: { cacheControl: "no-cache" },
        });
        await record(bucket, update);
        return `Uploaded ${file.name} to timecodes.`;
    }
    if (!handlers[update]) return new Response("Invalid update type.", { status: 400 });

    let job = jobs.get(update);
    if (!job) {
        job = { status: "Starting...", listeners: new Set() };
        jobs.set(update, job);
        const current = job;
        const send = (payload: Record<string, unknown>) => {
            const chunk = `data: ${JSON.stringify(payload)}\n\n`;
            for (const listener of current.listeners) listener(chunk);
        };
        void (async () => {
            try {
                const message = await handlers[update](bucket, status => {
                    current.status = status;
                    send({ status });
                });
                await record(bucket, update);
                current.status = message;
                send({ done: true, status: message });
            } catch (error) {
                send({ error: error instanceof Error ? error.message : String(error) });
            } finally {
                jobs.delete(update);
            }
        })();
    }

    const active = job;
    const encoder = new TextEncoder();
    let listener: ((chunk: string) => void) | undefined;
    const stream = new ReadableStream({
        start(controller) {
            listener = chunk => {
                try {
                    controller.enqueue(encoder.encode(chunk));
                    if (chunk.includes('"done":true') || chunk.includes('"error":')) controller.close();
                } catch {
                    if (listener) active.listeners.delete(listener);
                }
            };
            active.listeners.add(listener);
            listener(`data: ${JSON.stringify({ status: active.status })}\n\n`);
        },
        cancel() {
            if (listener) active.listeners.delete(listener);
        },
    });
    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache",
            Connection: "keep-alive",
        },
    });
}

export { action as loader };
