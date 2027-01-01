import { nearestPoint } from "../geometry";
import { resolveStation, trainGraph } from "../train/catalog";
import type { PlaybackStatus } from "../video";
import type { PC, PCCall, PCDirection, PCLink, PCPoint, PCState } from "./types";

export function selectPCDirection(pc: PC, state?: PCState) {
    return pc.direction.find(dir => state?.bound ? dir.bound === state.bound
        : state?.time !== undefined && dir.start.time <= state.time && state.time <= dir.end.time) ?? pc.direction[0];
}

export function clampPCTime(dir: PCDirection, time: number) {
    return Math.min(Math.max(time, dir.start.time), dir.end.time);
}

export function resolvePCTime(dir: PCDirection, state?: PCState) {
    const time = state?.time ?? (state?.position && nearestPoint(state.position, dir.tracks)?.time);
    return clampPCTime(dir, time ?? dir.start.time);
}

const order = new Map([...trainGraph.keys()].map((code, i) => [code, i]));

export function buildPCCalls(labels: PC["labels"], dir: PCDirection): PCCall[] {
    const groups = new Map<number, PCCall["entries"]>();
    for (const label of labels) {
        const { time } = label;
        if (time < dir.start.time || time > dir.end.time) continue;
        const text = label.text.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
        const code = text.split(/\W+/).filter(token => order.has(token)).sort((a, b) => order.get(a)! - order.get(b)!)[0];
        const entries = groups.get(time) ?? [];
        entries.push({ ...label, text, station: code ? resolveStation(code)?.name : undefined });
        groups.set(time, entries);
    }
    return [...groups].sort(([a], [b]) => a - b).map(([time, entries]) => ({
        time, entries: entries.sort((a, b) => a.text.localeCompare(b.text)),
    }));
}

export function buildPCLinks(dir: PCDirection, calls: PCCall[], linked: Record<string, PCLink[]>) {
    const result = new Set<PCLink>();
    function add({ id, time }: { id: string; time: number }, fallback = false) {
        const match = linked[id]?.find(link => link.start <= time && time <= link.end) ?? (fallback ? linked[id]?.[0] : undefined);
        if (match) result.add(match);
    }
    if (dir.next) add(dir.next, true);
    for (const { entries } of calls) for (const { link } of entries) if (link) add(link);
    return [...result];
}

export function getPCPosition(points: PCPoint[], time: number) {
    return Math.max(0, points.findLastIndex(point => point.time <= time));
}

export function getPCStatuses(calls: PCCall[], time: number): PlaybackStatus[] {
    return calls.map((call, i) => time >= call.time
        ? i === calls.length - 1 || time < call.time + 4 ? "current" : "previous"
        : i === 0 || time >= calls[i - 1].time + 4 ? "next" : "later");
}
