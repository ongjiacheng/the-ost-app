import { useMemo, useState } from "react";
import { useSearchParams } from "react-router";
import { buildBusCalls, resolveBusCall, selectBusDirection } from "../../lib/beta/bus/calls";
import { buildBusTracks } from "../../lib/geometry";
import { buildBusVolume } from "../../lib/volume/bus";
import { useBusDetails } from "./useBusDetails";
import { useBusPlayback } from "./useBusPlayback";
import { useVolumeData } from "./useVolumeData";
import type { View } from "../../lib/transport";
import type { loadBus } from "../../server/beta/services.server";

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
    const active = view === "volume", details = useBusDetails(route, call, service, !active), playback = useBusPlayback(route, direction, video);
    const volume = useVolumeData(active, {
        mode: "bus", origins: route.slice(0, -1).map(stop => stop.code), dests: route.slice(1).map(stop => stop.code), service: code, direction,
    });
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildBusVolume(
        route, paths, counts, filter, typeof selected === "number" ? selected : null, flow, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, paths, route, selected]);
    const change = (next: View) => { setView(next); if (next === "info") volume.setSelected(null); };
    const select = (next: number) => { setDirection(next); setView("info"); volume.setSelected(null); };
    return { ...playback, direction, view, route, service, video, call, map, active, details, volume, overlay, change, select };
}
