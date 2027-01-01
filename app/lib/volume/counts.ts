import { getDayType } from "../time";
import type { Flow, Mode } from "../transport";
import type { VolumeArc, VolumeFilter, VolumeMap, VolumeNode, VolumeSegment } from "./types";

export function countVolumeDays(period: string, weekday: boolean) {
    if (!period) return 1;
    const year = Number(period.slice(0, 4)), month = Number(period.slice(4));
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    let days = 0;
    for (let i = 1; i <= total; i++) if ((getDayType(Date.UTC(year, month - 1, i)) === "WD") === weekday) days++;
    return days;
}

export function getVolumeCount(counts: number[] | undefined, { day, hour, days = 1 }: { day: boolean; hour: number; days?: number }) {
    return Math.round((counts?.length
        ? day ? counts.slice(1).reduce((a, b) => a + b, 0) : (hour >= counts[0] ? counts[hour - counts[0] + 1] ?? 0 : 0) : 0) / days);
}

export function getVolumeScale(mode: Mode, day: boolean, aggregate = false) {
    return (mode === "train" ? 20 : 1) * (day ? 10 : 1) * (aggregate ? 5 : 1);
}

export function getVolumeStops({ mode, selected, scale }: Pick<VolumeMap, "mode" | "selected" | "scale">): [number, number, number] {
    return mode === "train" && selected === null ? [20 * scale, 50 * scale, 100 * scale] : [2 * scale, 10 * scale, 50 * scale];
}

export function getVolumeTier(count: number | null, scale: number) {
    return !count ? "text.disabled"
        : count <= 2 * scale ? "info.main"
            : count <= 10 * scale ? "success.main"
                : count <= 50 * scale ? "warning.main" : "error.main";
}

export function trimVolumeHours(hours: number[], round = true) {
    const start = hours.findIndex(v => v > 0);
    if (start === -1) return [];
    const slice = hours.slice(start, hours.findLastIndex(v => v > 0) + 1);
    return [start, ...(round ? slice.map(v => Math.round(v * 100) / 100) : slice)];
}

export function toPercent(load: number, cap: number) {
    return cap > 0 && load > 0 ? Math.max(1, Math.round(load / cap * 100)) : 0;
}

export function finalizeVolumes(
    mode: Mode, filter: VolumeFilter, percent: boolean, selected: string | number | null, selectedNode: VolumeNode | undefined,
    flow: Flow, nodes: VolumeNode[], segments: VolumeSegment[], arcs: VolumeArc[] = []
): VolumeMap {
    return {
        mode, day: filter.day, scale: getVolumeScale(mode, filter.day, selected === null), percent,
        selected, selectedNode, flow, nodes, segments, arcs,
        maxNode: Math.max(1, ...nodes.filter(n => selected === null || n.id !== selected).map(n => n.value)),
        maxSegment: Math.max(1, ...segments.map(s => s.value)), maxArc: Math.max(1, ...arcs.map(a => a.value)),
    };
}
