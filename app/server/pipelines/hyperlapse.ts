import { saveJson, type Bucket } from "../storage";

import type { HyperlapseType, VideoType } from "../../types";

type YouTubeType = {
    snippet: Pick<VideoType, "position" | "publishedAt" | "title"> & {
        videoOwnerChannelTitle?: string;
        resourceId: { videoId: string };
    };
};

export async function fetchYouTube(playlistId: string) {
    const endpoint = process.env.YOUTUBE_PLAYLIST_URL;
    const key = process.env.YOUTUBE_API_KEY;
    if (!endpoint || !key) throw new Error("Missing YouTube API configuration.");

    const items: YouTubeType[] = [];
    let token: string | undefined;
    do {
        const url = new URL(endpoint);
        url.searchParams.set("part", "snippet");
        url.searchParams.set("playlistId", playlistId);
        url.searchParams.set("maxResults", "50");
        url.searchParams.set("key", key);
        if (token) url.searchParams.set("pageToken", token);

        const response = await fetch(url).catch(error => {
            console.error("Failed to fetch YouTube playlist", error);
            throw error;
        });
        if (!response.ok) throw new Error(`Failed to download YouTube playlist: ${response.status}.`);
        const data: { items?: YouTubeType[]; nextPageToken?: string } = await response.json();
        items.push(...(data.items ?? []));
        token = data.nextPageToken;
    } while (token);

    return items.map(({ snippet }) => ({
        channelTitle: snippet.videoOwnerChannelTitle ?? "",
        position: snippet.position,
        publishedAt: snippet.publishedAt,
        title: snippet.title,
        videoId: snippet.resourceId.videoId,
    }));
}

export async function buildBusHyperlapse(bucket: Bucket, emit?: (message: string) => void) {
    const playlist = process.env.HYPERLAPSE_PLAYLIST_ID;
    if (!playlist) throw new Error("Missing HYPERLAPSE_PLAYLIST_ID.");
    emit?.("Downloading (0/1)...");
    const videos = await fetchYouTube(playlist);
    emit?.("Downloading (1/1)...");
    const files = new Map<string, HyperlapseType[]>();

    for (const video of videos) {
        const service = video.title.match(
            /(?:Trunk|Feeder|Jurong Industrial|Limited-Stop|Express|City Direct|Bus|Route|Service)\s+(\d+[A-Za-z]?)/i
        )?.[1];
        if (!service) continue;

        const explicit = video.title.match(/Direction\s+(\d+)/i)?.[1];
        const peak = video.title.match(/(Morning|Evening) Peak/i)?.[1].toLowerCase();
        const direction = Number(explicit ?? (peak === "evening" ? "2" : "1"));

        const group = files.get(service) ?? [];
        group.push({
            ...video,
            ServiceNo: service,
            Direction: direction,
        });
        files.set(service, group);
    }

    let saved = 0;
    emit?.(`Uploading (0/${files.size})...`);
    await Promise.all([...files].map(async ([service, data]) => {
        await saveJson(bucket, `hyperlapse/${service}.json`, data);
        emit?.(`Uploading (${++saved}/${files.size})...`);
    }));
}

export async function buildYouTubePlaylists(bucket: Bucket, emit?: (message: string) => void) {
    const lists = [
        ["bikethrough", process.env.BIKETHROUGH_PLAYLIST_ID, 3],
        ["cycling_tours", process.env.CYCLING_TOURS_PLAYLIST_ID, 6],
        ["walking_tours", process.env.WALKING_TOURS_PLAYLIST_ID, 7],
    ] as const;
    let loaded = 0;
    let saved = 0;
    emit?.(`Downloading (0/${lists.length})...`);
    const results = await Promise.all(lists.map(async ([name, playlist, trim]) => {
        if (!playlist) throw new Error(`Missing playlist ID for ${name}.`);
        const videos = (await fetchYouTube(playlist)).map(video => ({
            ...video,
            title: video.title.split(" ").slice(0, -trim).join(" "),
        }));
        emit?.(`Downloading (${++loaded}/${lists.length})...`);
        return [name, videos] as const;
    }));
    emit?.(`Uploading (0/${results.length})...`);
    await Promise.all(results.map(async ([name, videos]) => {
        await saveJson(bucket, `${name}.json`, videos);
        emit?.(`Uploading (${++saved}/${results.length})...`);
    }));
}
