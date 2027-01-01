import { Storage } from "@google-cloud/storage";
import { sources, type Source } from "../lib/datacaller/sources";
import { streamJob } from "./jobs.server";
import { buildBusServices } from "./pipelines/bus.server";
import { buildMap } from "./pipelines/maps.server";
import { buildNodeIndexes } from "./pipelines/nodes.server";
import { buildSiteIndex } from "./pipelines/site.server";
import { buildTrainSchedules } from "./pipelines/train.server";
import { buildBusHyperlapse, buildYouTubePlaylists } from "./pipelines/videos.server";
import { buildVolumes } from "./pipelines/volume.server";
import { fetchJson, type Bucket } from "./storage.server";
import { runUpload } from "./uploads.server";
import type { Updates } from "../lib/datacaller/types";

type Refresh = Exclude<Source, { upload: unknown }>["key"];
type Handler = (bucket: Bucket, emit: (message: string) => void, download: (url: string) => void) => Promise<string>;

const handlers: Record<Refresh, Handler> = {
    sitemap: async (bucket, emit) => { await buildSiteIndex(bucket, emit); return "Updated sitemap."; },
    hyperlapse: async (bucket, emit) => { await buildBusHyperlapse(bucket, emit); return "Updated bus hyperlapses."; },
    playlists: async (bucket, emit) => { await buildYouTubePlaylists(bucket, emit); return "Updated YouTube playlists."; },
    "map-bus": async (bucket, emit) => { await buildMap(bucket, 1152539, emit); return "Updated bus map."; },
    "map-train": async (bucket, emit) => { await buildMap(bucket, 3149676, emit); return "Updated train map."; },
    train: async (bucket, emit, download) => { await buildTrainSchedules(bucket, emit, download); return "Updated train schedule."; },
    bus: async (bucket, emit) => { await buildBusServices(bucket, emit); return "Updated bus routes."; },
    index: async (bucket, emit) => { await buildNodeIndexes(bucket, emit); return "Updated indexes."; },
    "pv-bus": (bucket, emit, download) => buildVolumes(bucket, "bus", emit, download),
    "pv-train": (bucket, emit, download) => buildVolumes(bucket, "train", emit, download),
};

export async function loadUpdates() {
    return (await fetchJson<Updates>("updated.json", { optional: true, cache: "no-store" })) ?? {};
}

export async function runUpdate(request: Request) {
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const form = await request.formData();
    if (form.get("secret") !== process.env.DATACALLER_SECRET) return new Response("Invalid password.", { status: 401 });
    const source = sources.find(item => item.key === form.get("update"));
    if (!source) return new Response("Invalid update type.", { status: 400 });
    const bucket = new Storage().bucket("the-ost-app");
    if ("upload" in source) return runUpload(bucket, source, form);
    return streamJob(bucket, source.key, (emit, download) => handlers[source.key](bucket, emit, download));
}
