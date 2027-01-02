import { useEffect, useMemo, useState } from "react";
import { useRevalidator } from "react-router";
import { GTFS_TTL, clearCache, getCache, setCache } from "../lib/cache";
import {
    buildRealtimeTrips, buildTrainAlerts, trainLines, type TrainCrowd, type TrainRealtime,
} from "../lib/train";
import type { View } from "../lib/transport";
import { buildTrainScope, buildTrainVolume } from "../lib/volume";
import type { loadTrain } from "../server/services.server";
import { useLoaderCache, usePolling } from "./usePolling";
import { useVolumeData } from "./useVolumeData";

export function useTrainService(data: Awaited<ReturnType<typeof loadTrain>>, scope: string[]) {
    const { revalidate } = useRevalidator(), { line } = data;
    const [view, setView] = useState<View>("info"), [pick, setPick] = useState({ from: line ?? "ALL", to: line ?? "ALL" });
    useLoaderCache(`train:${line ?? "ALL"}`, data, GTFS_TTL);
    useEffect(() => {
        const timer = setInterval(() => { clearCache("train:"); revalidate(); }, GTFS_TTL);
        return () => clearInterval(timer);
    }, [revalidate]);
    const { from: orig, to: dest } = pick, active = view === "volume";
    const lines = useMemo(() => line ? [line] : scope, [line, scope]);
    const realtime = useTrainRealtime(lines, !active);
    const alerts = useMemo(() => buildTrainAlerts(realtime?.alerts ?? [], lines), [realtime, lines]);
    const suspended = useMemo(() => new Set(
        (realtime?.alerts ?? []).filter(alert => alert.effect === "NO_SERVICE").flatMap(alert => alert.stops.map(stop => stop.split("_")[0]))
    ), [realtime]);
    const { from, to, same, tracks, target, query } = useMemo(() => buildTrainScope(data, orig, dest), [data, orig, dest]);
    const browsing = useMemo(() => {
        if (active) return data;
        const network = { ...data.network, features: data.network.features.filter(item => scope.includes(item.properties?.line)) };
        const trips = data.trips.filter(item => scope.some(id => trainLines[id].prefixes.includes(item.lineCode)));
        return { ...data, network, trips: buildRealtimeTrips(trips, realtime) };
    }, [active, data, realtime, scope]);
    const volume = useVolumeData(active, query);
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildTrainVolume(
        from, to, same, tracks, counts, filter, typeof selected === "string" ? selected : null, flow,
        estimated ? entry?.segments : undefined, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, from, same, selected, to, tracks]);
    const lock = orig !== dest && selected !== null && !(from.some(node => node.code === selected) && to.some(node => node.code === selected));
    const change = (next: View) => { setView(next); if (next === "info") volume.setSelected(null); };
    const setFrom = (next: string) => { setPick(prev => ({ ...prev, from: next })); volume.setSelected(null); };
    const setTo = (next: string) => { setPick(prev => ({ ...prev, to: next })); volume.setSelected(null); };
    return { view, pick, volume, browsing, overlay, target, lock, alerts, suspended, change, setFrom, setTo };
}

type Crowd = Record<string, TrainCrowd>;
const CROWD_TTL = 600_000, REALTIME_TTL = 60_000;

export function useTrainCrowd(lines: string[], enabled = true) {
    const [crowd, setCrowd] = useState<Crowd>({});
    usePolling(enabled && lines.join(","), CROWD_TTL, async signal => {
        const out: Crowd = {}, missing: string[] = [];
        for (const line of lines) {
            const hit = getCache<Crowd>(`crowd:${line}`);
            if (hit) Object.assign(out, hit); else missing.push(line);
        }
        if (missing.length) {
            const response = await fetch(`/api/train-crowd?${new URLSearchParams(missing.map(line => ["Line", line]))}`, { signal });
            if (response.ok) {
                const data: Crowd = await response.json();
                for (const line of missing) setCache(`crowd:${line}`, data, CROWD_TTL - Date.now() % CROWD_TTL);
                Object.assign(out, data);
            }
        }
        if (!signal.aborted) setCrowd(out);
    }, true);
    return crowd;
}

export function useTrainRealtime(lines: string[], enabled = true) {
    const [realtime, setRealtime] = useState<TrainRealtime | null>(null);
    const key = enabled ? lines.join(",") || "ALL" : "";
    useEffect(() => {
        if (!key) return;
        const controller = new AbortController(), { signal } = controller, list = key === "ALL" ? [] : key.split(",");
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            const cacheKey = `rt:${[...list].sort().join(",")}`;
            let data = getCache<TrainRealtime>(cacheKey) ?? null;
            if (!data) {
                const query = new URLSearchParams(list.map(line => ["Line", line]));
                const response = await fetch(`/api/train-realtime${list.length ? `?${query}` : ""}`, { signal }).catch(() => null);
                if (response?.ok) data = setCache(cacheKey, await response.json() as TrainRealtime, REALTIME_TTL);
            }
            if (signal.aborted || !data) return;
            setRealtime(data);
            if (data.alerts.length || Object.keys(data.updates).length) timer = setTimeout(refresh, REALTIME_TTL);
        }
        void refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [key]);
    return realtime;
}
