import { Storage } from "@google-cloud/storage";

import { buildBusRoutes } from "../server/pipelines/bus-routes";
import { buildBusHyperlapse, buildYouTubePlaylists } from "../server/pipelines/hyperlapse";
import { buildMap } from "../server/pipelines/osm-map";
import { buildSiteIndex } from "../server/pipelines/site-index";
import { buildTrainSchedules } from "../server/pipelines/train-schedules";
import { base, saveJson, type Bucket } from "../server/storage";

import type { Route } from "./+types/api.update";

const handlers: Record<string, (bucket: Bucket) => Promise<string>> = {
    sitemap: async bucket => {
        await buildSiteIndex(bucket);
        return "Updated sitemap.";
    },
    hyperlapse: async bucket => {
        await Promise.all([buildBusHyperlapse(bucket), buildYouTubePlaylists(bucket)]);
        await saveJson(bucket, "hyperlapse/updated.json", new Date().toISOString());
        return "Updated YouTube data.";
    },
    map: async bucket => {
        await buildMap(bucket);
        await saveJson(bucket, "map/updated.json", new Date().toISOString());
        return "Updated map data.";
    },
    train: async bucket => {
        await buildTrainSchedules(bucket);
        await saveJson(bucket, "train/updated.json", new Date().toISOString());
        return "Updated train schedules.";
    },
    bus: async bucket => {
        await buildBusRoutes(bucket);
        await saveJson(bucket, "bus/updated.json", new Date().toISOString());
        return "Updated bus data.";
    },
};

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
    if (form.get("secret") !== process.env.DATACALLER_SECRET) return "Invalid password.";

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
        return `Uploaded ${file.name} to timecodes.`;
    }
    return handlers[update] ? handlers[update](bucket) : "Invalid update type.";
}

export { action as loader };
