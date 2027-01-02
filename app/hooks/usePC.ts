import type { FeatureCollection } from "geojson";
import { useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import {
    buildPCBrowse,
    buildPCCalls,
    buildPCLinks,
    buildPCNetwork,
    clampPCTime,
    getPCPosition,
    getPCStatuses,
    resolvePCTime,
    selectPCDirection,
    pcHref,
    type PCState,
} from "../lib/pc";
import { usePlayback } from "./usePlayback";
import type { loadPC } from "../server/pc.server";

export function usePC({ pc, linked }: Awaited<ReturnType<typeof loadPC>>) {
    const navigate = useNavigate(), location = useLocation();
    const [selected, setSelected] = useState<PCState>(), state: PCState | undefined = selected ?? location.state;
    const dir = selectPCDirection(pc, state), start = useMemo(() => resolvePCTime(dir, state), [dir, state]);
    const [time, setTime] = useState(start), ended = useRef(false);
    const { iframe, seek } = usePlayback((next, send) => {
        const target = clampPCTime(dir, next);
        setTime(target);
        if (target !== next) send("seekTo", [target, true]);
        if (next < dir.end.time) return;
        send("pauseVideo");
        if (ended.current || !dir.next) return;
        ended.current = true;
        const { id, bound, time: resume } = dir.next;
        navigate(pcHref(id), { preventScrollReset: true, state: { bound, time: resume, autoplay: true } satisfies PCState });
    });
    const play = (next: number) => {
        const target = clampPCTime(dir, next);
        ended.current = false;
        setTime(target);
        seek(target, true);
    };
    const select = (bound: string) => {
        ended.current = false;
        setSelected({ bound });
        setTime(selectPCDirection(pc, { bound }).start.time);
    };
    const calls = useMemo(() => buildPCCalls(pc.labels, dir), [pc.labels, dir]);
    const adjacent = useMemo(() => buildPCLinks(dir, calls, linked), [dir, calls, linked]);
    return {
        dir, start, time, iframe, play, select, autoplay: Boolean(state?.autoplay),
        calls, adjacent, current: getPCPosition(dir.tracks, time), statuses: getPCStatuses(calls, time),
    };
}

export function usePCBrowse(network?: FeatureCollection) {
    const [route, setRoute] = useState("all"), [search, setSearch] = useState("");
    const { routes, rows } = useMemo(() => buildPCBrowse(network, route, search), [network, route, search]);
    const filtered = useMemo(() => buildPCNetwork(network, route), [network, route]);
    return { route, setRoute, search, setSearch, routes, rows, filtered };
}
