import { useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { buildBrowseHash } from "../../lib/beta/browse";
import { buildBusBrowse, buildBusStatuses, buildCallArrivals } from "../../lib/beta/bus";
import { buildBusCalls, resolveBusCall, selectBusDirection } from "../../lib/bus/calls";
import { buildStopRows, buildStopSchedule } from "../../lib/bus/timings";
import { buildBusTracks } from "../../lib/geometry";
import { getDayType } from "../../lib/time";
import { buildBusVolume } from "../../lib/volume/bus";
import { useBusArrivals } from "../useBusArrivals";
import { useClock } from "../useClock";
import { usePlayback } from "../usePlayback";
import { useVolumeData } from "../useVolumeData";
import { usePageNavigate as useNavigate } from "./useUI";
import type { BusArrival, BusCall, BusService, StopIndex } from "../../lib/bus/types";
import type { View } from "../../lib/transport";
import type { Hyperlapse, PlaybackStatus } from "../../lib/video";
import type { loadBus } from "../../server/beta/services.server";

export type BusDetailsTab = "arrivals" | "services" | "timings";

export function useBusBrowse() {
    const [search, setSearch] = useState(""), [params, setParams] = useSearchParams(), location = useLocation(), navigate = useNavigate();
    const raw = params.get("view"), view = raw === "package" || raw === "operator" ? raw : "type";
    const browse = useMemo(() => buildBusBrowse(view, buildBrowseHash(location.hash), search), [view, location.hash, search]);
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

function useBusDetails(route: BusCall[], target: BusCall | undefined, service: BusService, enabled: boolean) {
    const [picked, setPicked] = useState<{ direction: number; sequence: number }>(), [tab, setTab] = useState<BusDetailsTab>("arrivals");
    const stop = route.find(call => call.Direction === picked?.direction && call.StopSequence === picked?.sequence) ?? target ?? route[0];
    const arrival = useBusArrivals(stop?.code ?? "", service.ServiceNo, enabled && Boolean(stop) && tab === "arrivals");
    const select = (call: BusCall) => setPicked({ direction: call.Direction, sequence: call.StopSequence });
    return { stop, tab, select, change: setTab, arrivals: stop ? buildCallArrivals(stop, service, arrival) : undefined };
}

function useBusPlayback(route: BusCall[], direction: number, video?: Hyperlapse) {
    const [state, setState] = useState<{ video: string; direction: number; statuses: PlaybackStatus[] }>();
    const { iframe, seek: play, playing } = usePlayback(time => {
        if (!video) return;
        const statuses = buildBusStatuses(route, time);
        setState(prev => prev?.video === video.videoId && prev.direction === direction && prev.statuses.length === statuses.length
            && prev.statuses.every((status, index) => status === statuses[index]) ? prev : { video: video.videoId, direction, statuses });
    });
    return { iframe, play, playing, statuses: state?.video === video?.videoId && state?.direction === direction ? state.statuses : [] };
}

export function useBusService(data: Awaited<ReturnType<typeof loadBus>>) {
    const { code, now, routes, services, hyperlapses, maps, timecodes } = data, [params] = useSearchParams();
    const target = useMemo(() => resolveBusCall(routes, params), [routes, params]);
    const [direction, setDirection] = useState(() => selectBusDirection(routes, services, params, now, target));
    const [view, setView] = useState<View>("info");
    const route = useMemo(() => buildBusCalls(routes, direction, timecodes[direction]), [routes, direction, timecodes]);
    const service = services.find(item => item.Direction === direction)!, video = hyperlapses.find(item => item.Direction === direction);
    const call = route.find(stop => stop.Direction === target?.Direction && stop.StopSequence === target.StopSequence);
    const map = useMemo(() => ({
        ...maps, features: maps.features.filter(feature => String(feature.properties?.direction) === String(direction)),
    }), [maps, direction]);
    const paths = useMemo(() => buildBusTracks(map.features, route.map(stop => ({
        lng: stop.Longitude, lat: stop.Latitude, distance: stop.Distance,
    }))), [map, route]);
    const active = view === "volume", playback = useBusPlayback(route, direction, video);
    const playing = !active && Boolean(video) && playback.playing, details = useBusDetails(route, call, service, !active && !playing);
    const volume = useVolumeData(active, {
        mode: "bus", origins: route.slice(0, -1).map(stop => stop.code), dests: route.slice(1).map(stop => stop.code), service: code, direction,
    });
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildBusVolume(
        route, paths, counts, filter, typeof selected === "number" ? selected : null, flow, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, paths, route, selected]);
    const change = (next: View) => { setView(next); if (next === "info") volume.setSelected(null); };
    const select = (next: number) => { setDirection(next); setView("info"); volume.setSelected(null); };
    return { ...playback, playing, direction, view, route, service, video, call, map, active, details, volume, overlay, change, select };
}

export function useStopTimings(stop: Pick<StopIndex, "code" | "schedules">, now: number, services: BusArrival["Services"] | undefined) {
    const [selection, setWeekly] = useState<boolean>(), time = useClock(now);
    const rows = useMemo(() => services && buildStopRows(services, stop.schedules), [services, stop]);
    const available = rows?.some(row => row.arrivals.length), weekly = selection ?? (services !== undefined && !available);
    const schedules = useMemo(() => weekly ? buildStopSchedule(stop) : [], [weekly, stop]);
    return { time, rows, available, weekly, schedules, current: getDayType(time, 3), setWeekly };
}
