import { useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { nearestPoint } from "../lib/geometry";
import { buildPCRoute, pcHref, type PCDirection, type PCState } from "../lib/pc";
import type { PlaybackStatus } from "../lib/transport";
import type { loadPC } from "../server/pc.server";
import { usePlayback } from "./usePlayback";

export function usePC({ pc, linked }: Awaited<ReturnType<typeof loadPC>>) {
    const navigate = useNavigate(), location = useLocation();
    const [selected, setSelected] = useState<PCState>(), state: PCState | undefined = selected ?? location.state;
    const pick = (next?: PCState) => pc.direction.find(dir => next?.bound ? dir.bound === next.bound
        : next?.time !== undefined && dir.start.time <= next.time && next.time <= dir.end.time) ?? pc.direction[0];
    const clamp = (target: PCDirection, value: number) => Math.min(Math.max(value, target.start.time), target.end.time);
    const dir = pick(state);
    const start = useMemo(() => clamp(
        dir, state?.time ?? (state?.position && nearestPoint(state.position, dir.tracks)?.time) ?? dir.start.time
    ), [dir, state]);
    const [time, setTime] = useState(start), ended = useRef(false);
    const { iframe, seek } = usePlayback((next, send) => {
        const target = clamp(dir, next);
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
        const target = clamp(dir, next);
        ended.current = false;
        setTime(target);
        seek(target, true);
    };
    const select = (bound: string) => {
        ended.current = false;
        setSelected({ bound });
        setTime(pick({ bound }).start.time);
    };
    const { calls, adjacent } = useMemo(() => buildPCRoute(pc.labels, dir, linked), [pc.labels, dir, linked]);
    const statuses: PlaybackStatus[] = calls.map((call, i) => time >= call.time
        ? i === calls.length - 1 || time < call.time + 4 ? "current" : "previous"
        : i === 0 || time >= calls[i - 1].time + 4 ? "next" : "later");
    return {
        dir, start, time, iframe, play, select, autoplay: Boolean(state?.autoplay),
        calls, adjacent, current: Math.max(0, dir.tracks.findLastIndex(point => point.time <= time)), statuses,
    };
}
