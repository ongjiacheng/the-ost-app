import { fetchPCNetwork } from "./pc.server";
import { fetchJson } from "./storage.server";
import type { Video } from "../lib/transport";

async function fetchTourVideos(mode: "walking" | "cycling") {
    return (await fetchJson<Video[]>(`${mode}_tours.json`, { error: `Failed to fetch ${mode} tour videos` }))!;
}

export async function loadWalk() {
    return { videos: await fetchTourVideos("walking") };
}

export async function loadCycle() {
    const [videos, network] = await Promise.all([fetchTourVideos("cycling"), fetchPCNetwork()]);
    return { videos, network };
}
