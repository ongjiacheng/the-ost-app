import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import {
    buildBusCalls, buildBusPositions, fetchBusArrivals, selectBusDirection,
    type BusArrival, type BusCall, type BusPosition, type BusService,
} from "../lib/bus";
import { buildBusTracks } from "../lib/geometry";
import type { PlaybackStatus, View } from "../lib/transport";
import { buildBusVolume } from "../lib/volume";
import type { loadBus } from "../server/services.server";
import { usePlayback } from "./usePlayback";
import { usePolling } from "./usePolling";
import { useVolumeData } from "./useVolumeData";

export function useBusService(data: Awaited<ReturnType<typeof loadBus>>) {
    const { code, now, routes, services, hyperlapses, maps, timecodes } = data, [params] = useSearchParams();
    const target = useMemo(
        () => routes.filter(stop => stop.BusStopCode === params.get("stop"))[Math.max(0, Number(params.get("visit") || 1) - 1)],
        [routes, params]
    );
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
        let earliest = Infinity, next: number | null = null;
        const statuses: PlaybackStatus[] = [];
        route.forEach(({ time: at }, index) => {
            statuses.push(at !== undefined && at + 3 <= time ? "previous" : "later");
            if (at !== undefined && at + 3 > time && at < earliest) [earliest, next] = [at, index];
        });
        if (next !== null) statuses[next] = time >= earliest ? "current" : "next";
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
    return { iframe, play, statuses, direction, view, route, service, video, call, map, active, volume, overlay, change, select };
}

export function useBusArrivals(code: string, service?: string, enabled = true) {
    const key = `${code}:${service ?? ""}`;
    const [state, setState] = useState<{ key: string; data: BusArrival | null }>();
    usePolling(enabled && key, 20_000, async signal => {
        try {
            const data = await fetchBusArrivals(code, signal, service);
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
        const buses = await buildBusPositions(calls, service, code => fetchBusArrivals(code, signal, service.ServiceNo));
        if (!signal.aborted && buses) setState({ calls, buses });
    });
    return state?.calls === calls ? state.buses : undefined;
}
