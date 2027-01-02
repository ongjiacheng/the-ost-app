import { useMemo, useState } from "react";
import { useLocation, useSearchParams, useNavigate } from "react-router";
import {
    buildBusBrowse,
    buildBusStatuses,
    buildCallArrivals,
    buildBusCalls,
    resolveBusCall,
    selectBusDirection,
    buildStopRows,
    buildStopSchedule,
    type BusArrival,
    type BusCall,
    type BusService,
    type StopIndex,
    buildBusPositions,
    sampleBusStops,
    type BusPosition,
} from "../lib/bus";
import { buildBusTracks } from "../lib/geometry";
import { getDayType } from "../lib/time";
import { buildBusVolume } from "../lib/volume";
import { useClock } from "./useUI";
import { usePlayback } from "./usePlayback";
import { useVolumeData } from "./useVolumeData";
import type { View } from "../lib/transport";
import type { PlaybackStatus } from "../lib/video";
import type { loadBus } from "../server/services.server";
import { usePolling } from "./usePolling";

export type BusDetailsTab = "arrivals" | "services" | "timings";

export function useBusBrowse() {
    const [search, setSearch] = useState(""), [params, setParams] = useSearchParams(), location = useLocation(), navigate = useNavigate();
    const raw = params.get("view"), view = raw === "package" || raw === "operator" ? raw : "type";
    const browse = useMemo(() => {
        try { return buildBusBrowse(view, decodeURIComponent(location.hash.replace(/^#/, "")), search); }
        catch { return buildBusBrowse(view, "", search); }
    }, [view, location.hash, search]);
    const change = (next: string) => setParams(prev => {
        const params = new URLSearchParams(prev);
        params.set("view", next);
        return params;
    }, { preventScrollReset: true });
    const select = (name: string) => navigate({
        pathname: location.pathname, search: location.search, hash: name ? encodeURIComponent(`${view}-${name}`) : "",
    }, { preventScrollReset: true });
    return { ...browse, search, setSearch, view, change, select };
}

export function useBusService(data: Awaited<ReturnType<typeof loadBus>>) {
    const { code, now, routes, services, hyperlapses, maps, timecodes } = data, [params] = useSearchParams();
    const target = useMemo(() => resolveBusCall(routes, params), [routes, params]);
    const [direction, setDirection] = useState(() => selectBusDirection(routes, services, params, now, target));
    const [view, setView] = useState<View>("info");
    const [playback, setPlayback] = useState<{ video: string; direction: number; statuses: PlaybackStatus[] }>();
    const route = useMemo(() => buildBusCalls(routes, direction, timecodes[direction]), [routes, direction, timecodes]);
    const service = services.find(item => item.Direction === direction)!, video = hyperlapses.find(item => item.Direction === direction);
    const call = route.find(stop => stop.Direction === target?.Direction && stop.StopSequence === target.StopSequence);
    const map = useMemo(() => ({
        ...maps, features: maps.features.filter(feature => String(feature.properties?.direction) === String(direction)),
    }), [maps, direction]);
    const paths = useMemo(() => buildBusTracks(map.features, route.map(stop => ({
        lng: stop.Longitude, lat: stop.Latitude, distance: stop.Distance,
    }))), [map, route]);
    const active = view === "volume";
    const { iframe, seek: play } = usePlayback(time => {
        if (!video) return;
        const statuses = buildBusStatuses(route, time);
        setPlayback(prev => prev?.video === video.videoId && prev.direction === direction && prev.statuses.length === statuses.length
            && prev.statuses.every((status, index) => status === statuses[index]) ? prev : { video: video.videoId, direction, statuses });
    });
    const statuses = playback?.video === video?.videoId && playback?.direction === direction ? playback.statuses : [];
    const volume = useVolumeData(active, {
        mode: "bus", origins: route.slice(0, -1).map(item => item.code), dests: route.slice(1).map(item => item.code), service: code, direction,
    });
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildBusVolume(
        route, paths, counts, filter, typeof selected === "number" ? selected : null, flow, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, paths, route, selected]);
    const change = (next: View) => { setView(next); if (next === "info") volume.setSelected(null); };
    const select = (next: number) => { setDirection(next); setView("info"); volume.setSelected(null); };
    return {
        iframe, play, statuses, direction, view, route, service, video, call, map, active, volume, overlay, change, select,
    };
}

export function useBusStopDetails(stop: BusCall, service: BusService, now: number) {
    const [tab, setTab] = useState<BusDetailsTab>("arrivals");
    const arrival = useBusArrivals(stop.code, service.ServiceNo, tab === "arrivals");
    const time = useClock(now, tab === "arrivals");
    return { tab, change: setTab, arrivals: buildCallArrivals(stop, service, arrival), time };
}

export function useStopTimings(stop: Pick<StopIndex, "code" | "schedules">, now: number, services: BusArrival["Services"] | undefined) {
    const [selection, setWeekly] = useState<boolean>(), time = useClock(now);
    const rows = useMemo(() => services && buildStopRows(services, stop.schedules), [services, stop]);
    const available = rows?.some(row => row.arrivals.length), weekly = selection ?? (services !== undefined && !available);
    const schedules = useMemo(() => weekly ? buildStopSchedule(stop) : [], [weekly, stop]);
    return { time, rows, available, weekly, schedules, current: getDayType(time, 3), setWeekly };
}

async function loadArrivals(code: string, signal: AbortSignal, service?: string): Promise<BusArrival> {
    const params = new URLSearchParams({ BusStopCode: code });
    if (service) params.set("ServiceNo", service);
    const response = await fetch(`/api/bus-arrival?${params}`, { signal });
    if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
    return response.json();
}

export function useBusArrivals(code: string, service?: string, enabled = true) {
    const key = `${code}:${service ?? ""}`;
    const [state, setState] = useState<{ key: string; data: BusArrival | null }>();
    usePolling(enabled && key, 20_000, async signal => {
        try {
            const data = await loadArrivals(code, signal, service);
            if (!signal.aborted) setState({ key, data });
        } catch (error) {
            if (!signal.aborted) setState(prev => service && prev?.key === key ? prev : { key, data: null });
            throw error;
        }
    });
    return state?.key === key ? state.data : undefined;
}

export function useBusPositions(calls: BusCall[], service: BusService, enabled: boolean) {
    const [state, setState] = useState<{ calls: BusCall[]; buses: BusPosition[] }>();
    usePolling(enabled && calls.length && calls, 20_000, async signal => {
        const sampled = sampleBusStops(calls, service, Date.now());
        const results = await Promise.allSettled(sampled.map(stop => loadArrivals(stop.code, signal, service.ServiceNo)));
        if (signal.aborted) return;
        const buses = buildBusPositions(sampled, service, results);
        if (buses) setState({ calls, buses });
    });
    return state?.calls === calls ? state.buses : undefined;
}
