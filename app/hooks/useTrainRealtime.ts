import { useEffect, useState } from "react";
import { getCache, setCache } from "../lib/cache";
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
    const key = enabled ? lines.join(",") || "ALL" : "";
    useEffect(() => {
        if (!key) return;
        const controller = new AbortController(), { signal } = controller;
        const list = key === "ALL" ? [] : key.split(",");
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            const data = await loadRealtime(list, signal).catch(() => null);
            if (signal.aborted || !data) return;
            setRealtime(data);
            if (data.alerts.length || Object.keys(data.updates).length) timer = setTimeout(refresh, REALTIME_TTL);
        }
        void refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [key]);
    return realtime;
}
