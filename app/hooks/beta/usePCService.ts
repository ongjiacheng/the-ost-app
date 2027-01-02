import { useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import { buildPCCalls, buildPCLinks, clampPCTime, getPCPosition, getPCStatuses, resolvePCTime, selectPCDirection } from "../../lib/pc/calls";
import { pcHref } from "../../lib/pc/catalog";
import { usePlayback } from "../usePlayback";
import { usePageNavigate as useNavigate } from "./useUI";
import type { PCState } from "../../lib/pc/types";
import type { loadPC } from "../../server/pc.server";

export function usePCService({ pc, linked }: Awaited<ReturnType<typeof loadPC>>) {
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
