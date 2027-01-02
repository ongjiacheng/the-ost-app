import { useMemo } from "react";
import { buildPCCalls, buildPCLinks, getPCPosition, getPCStatuses } from "../../lib/pc/calls";
import { usePCPlayback } from "./usePCPlayback";
import type { loadPC } from "../../server/pc.server";

export function usePCService({ pc, linked }: Awaited<ReturnType<typeof loadPC>>) {
    const playback = usePCPlayback(pc), { dir, time } = playback;
    const calls = useMemo(() => buildPCCalls(pc.labels, dir), [pc.labels, dir]);
    const adjacent = useMemo(() => buildPCLinks(dir, calls, linked), [dir, calls, linked]);
    return { ...playback, calls, adjacent, current: getPCPosition(dir.tracks, time), statuses: getPCStatuses(calls, time) };
}
