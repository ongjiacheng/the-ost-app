import { useState } from "react";
import { getCache, setCache } from "../../lib/beta/cache";
import { usePolling } from "../usePolling";
import type { TrainCrowd } from "../../lib/train/types";

type Crowd = Record<string, TrainCrowd>;
const CROWD_TTL = 600_000;

async function loadCrowd(lines: string[], signal?: AbortSignal): Promise<Crowd> {
    const out: Crowd = {}, missing: string[] = [];
    for (const line of lines) {
        const hit = getCache<Crowd>(`crowd:${line}`);
        if (hit) Object.assign(out, hit); else missing.push(line);
    }
    if (!missing.length) return out;
    const response = await fetch(`/api/train-crowd?${new URLSearchParams(missing.map(line => ["Line", line]))}`, { signal });
    if (!response.ok) return out;
    const data: Crowd = await response.json();
    for (const line of missing) setCache(`crowd:${line}`, data, CROWD_TTL - Date.now() % CROWD_TTL);
    return { ...out, ...data };
}

export function useTrainCrowd(lines: string[], enabled = true) {
    const [crowd, setCrowd] = useState<Crowd>({});
    usePolling(enabled && lines.join(","), CROWD_TTL, async signal => {
        const data = await loadCrowd(lines, signal).catch(() => ({}));
        if (!signal.aborted) setCrowd(data);
    }, true);
    return crowd;
}
