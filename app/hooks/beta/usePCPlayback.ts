import { usePageNavigate as useNavigate } from "./usePageNavigate";
import { useMemo, useRef, useState } from "react";
import { useLocation } from "react-router";
import { clampPCTime, resolvePCTime, selectPCDirection } from "../../lib/pc/calls";
import { pcHref } from "../../lib/pc/catalog";
import { usePlayback } from "../usePlayback";
import type { PC, PCState } from "../../lib/pc/types";

export function usePCPlayback(pc: PC) {
    const navigate = useNavigate(), location = useLocation();
    const [selected, setSelected] = useState<PCState>();
    const state: PCState | undefined = selected ?? location.state;
    const dir = selectPCDirection(pc, state);
    const start = useMemo(() => resolvePCTime(dir, state), [dir, state]);
    const [time, setTime] = useState(start), ended = useRef(false);
    const { iframe, seek } = usePlayback((time, send) => {
        const target = clampPCTime(dir, time);
        setTime(target);
        if (target !== time) send("seekTo", [target, true]);
        if (time < dir.end.time) return;
        send("pauseVideo");
        if (ended.current || !dir.next) return;
        ended.current = true;
        const { id, bound, time: next } = dir.next;
        navigate(pcHref(id), { preventScrollReset: true, state: { bound, time: next, autoplay: true } satisfies PCState });
    });
    function play(time: number) {
        const target = clampPCTime(dir, time);
        ended.current = false;
        setTime(target);
        seek(target, true);
    }
    function select(bound: string) {
        ended.current = false;
        setSelected({ bound });
        setTime(selectPCDirection(pc, { bound }).start.time);
    }
    return { dir, start, time, iframe, play, select, autoplay: Boolean(state?.autoplay) };
}
