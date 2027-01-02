import { useState } from "react";
import { getCache, setCache } from "../lib/cache";
import { usePolling } from "./usePolling";
import type { TrainRealtime } from "../lib/train/types";

const REALTIME_TTL = 60_000;

async function loadRealtime(lines: string[], signal?: AbortSignal): Promise<TrainRealtime | null> {
    const key = `rt:${[...lines].sort().join(",")}`;
    const hit = getCache<TrainRealtime>(key);
    if (hit) return hit;
    const query = new URLSearchParams(lines.map(line => ["Line", line]));
    const response = await fetch(`/api/train-realtime${lines.length ? `?${query}` : ""}`, { signal });
    if (!response.ok) return null;
    const data: TrainRealtime = await response.json();
    setCache(key, data, REALTIME_TTL);
    return data;
}

export function useTrainRealtime(lines: string[], enabled = true) {
    const [realtime, setRealtime] = useState<TrainRealtime | null>(null);
    usePolling(enabled && (lines.join(",") || "ALL"), REALTIME_TTL, async signal => {
        const data = await loadRealtime(lines, signal).catch(() => null);
        if (!signal.aborted && data) setRealtime(data);
    });
    return realtime;
}
