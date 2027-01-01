import { saveJson, type Bucket } from "./storage.server";
import type { UpdateEvent, Updates } from "../lib/datacaller/types";

type Job = { status: string; listeners: Set<(chunk: string) => void> };

const jobs = new Map<string, Job>();

async function recordUpdate(bucket: Bucket, key: string) {
    let data: Updates;
    try { const [raw] = await bucket.file("updated.json").download(); data = JSON.parse(raw.toString()); } catch { data = {}; }
    data[key] = new Date().toISOString();
    await saveJson(bucket, "updated.json", data);
}

export function streamJob(bucket: Bucket, key: string, run: (emit: (message: string) => void, download: (url: string) => void) => Promise<string>) {
    let job = jobs.get(key);
    if (!job) {
        job = { status: "Starting...", listeners: new Set() };
        jobs.set(key, job);
        const current = job;
        const send = (payload: UpdateEvent) => {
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
