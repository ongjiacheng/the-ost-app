import { useEffect, useMemo, useRef, useState } from "react";
import { useRevalidator, useNavigate } from "react-router";
import {
    buildStationSchedules,
    buildTrainBrowse,
    buildTrainNetwork,
    getTrainFocus,
    trainLines,
    type TrainPattern,
    type TrainCrowd,
    type TrainRealtime,
    buildRealtimeStation,
    buildRealtimeTrips,
    buildSuspendedStops,
    buildTrainAlerts,
    type RealtimeTimingRow,
    collectTrainLegs,
    type DailyTimingRow,
} from "../lib/train";
import { GTFS_TTL, clearCache, getCache, setCache } from "../lib/cache";
import { serviceHref, type View } from "../lib/transport";
import { buildTrainScope, buildTrainVolume } from "../lib/volume";
import { useClock } from "./useUI";
import { useLoaderCache, usePolling } from "./usePolling";
import { useVolumeData } from "./useVolumeData";
import type { loadTrain } from "../server/services.server";

export type TrainSelection = { code: string; trip: number; run: number; departure: number };

export type TrainMode = "all" | "mrt" | "lrt";

export function useTrainBrowse(mode: TrainMode, line?: string) {
    const [search, setSearch] = useState(""), navigate = useNavigate();
    const groups = useMemo(() => buildTrainBrowse(mode, line, search), [mode, line, search]);
    const scope = useMemo(
        () => Object.keys(trainLines).filter(id => mode === "all" || id.endsWith("LRT") === (mode === "lrt")), [mode]
    );
    const select = (id: string) => {
        if (id === (line ?? mode)) return;
        const to = id === "all" ? "/train" : id === "mrt" || id === "lrt" ? `/train/${id}` : serviceHref({ mode: "train", code: id });
        navigate(to, { preventScrollReset: true });
    };
    return { search, setSearch, groups, scope, select };
}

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
    const suspended = useMemo(() => buildSuspendedStops(realtime?.alerts ?? []), [realtime]);
    const { from, to, same, tracks, target, query } = useMemo(() => buildTrainScope(data, orig, dest), [data, orig, dest]);
    const browsing = useMemo(() => {
        if (active) return data;
        const scoped = buildTrainNetwork(data, scope);
        return { ...scoped, trips: buildRealtimeTrips(scoped.trips, realtime) };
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

export function useStationRealtime(station: { codes: string[]; lines: string[]; timings: DailyTimingRow[] }, trips: TrainPattern[]) {
    const realtime = useTrainRealtime(station.lines);
    const state = useMemo(() => buildRealtimeStation(station.timings, trips, realtime), [station.timings, trips, realtime]);
    const alerts = useMemo(() => buildTrainAlerts(realtime?.alerts ?? [], station.lines, station.codes), [realtime, station.lines, station.codes]);
    return { ...state, alerts };
}

export function useStationTimings(station: { codes: string[]; lines: string[]; timings: RealtimeTimingRow[] }, now: number) {
    const time = useClock(now), [selection, setWeekly] = useState<boolean>();
    const [selected, setSelected] = useState<TrainSelection | null>(null), crowd = useTrainCrowd(station.lines);
    const schedules = useMemo(() => buildStationSchedules(station, time), [station, time]);
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length || row.suspended));
    return { time, selected, setSelected, crowd, schedules, weekly, setWeekly };
}

export function useStationJourney(selected: TrainSelection | null, trips: TrainPattern[], time: number) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = useMemo(
        () => selected ? collectTrainLegs(trips, selected.trip, selected.run, selected.code, selected.departure) : undefined,
        [selected, trips]
    );
    useEffect(() => {
        if (!selected) return;
        const frame = requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" }));
        return () => cancelAnimationFrame(frame);
    }, [selected]);
    return { anchor, data, active: data ? getTrainFocus(data.legs, time) : undefined };
}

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

function useTrainRealtime(lines: string[], enabled = true) {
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
