import { useEffect, useState } from "react";

import { getPeriodDays } from "../lib/time";

import type { VolumeMapType, VolumeModeType } from "../types";

type Cap = [number[], number[]] | Record<string, [number[], number[]]>;
type Entry = { data: VolumeMapType; weighted?: VolumeMapType; segments?: Record<string, [number[], number[]]>; capacity?: Cap };

export function useVolumeData({
    active, mode, origins, dests, line, service, direction,
}: {
    active: boolean;
    mode: VolumeModeType;
    origins: { code: string }[];
    dests: { code: string }[];
    line?: string;
    service?: string;
    direction?: number;
}) {
    const [periods, setPeriods] = useState<string[]>([]), [period, setPeriod] = useState(""), [day, setDay] = useState(false);
    const [hour, setHour] = useState(() => new Date().getHours()), [weekday, setWeekday] = useState(() => ![0, 6].includes(new Date().getDay()));
    const [estimated, setEstimated] = useState(true);
    const [ready, setReady] = useState(false), [cache, setCache] = useState<Record<string, Entry>>({});
    const [selected, setSelected] = useState<string | number | null>(null), [flow, setFlow] = useState<"from" | "to">("from");
    const extra = line ? `|L:${line}` : service ? `|S:${service}:${direction ?? ""}` : "";
    const scope = `${origins.map(r => r.code).join(",")}|${dests.map(r => r.code).join(",")}${extra}`;
    const key = period ? `${period}|${scope}` : "";
    const entry = key ? cache[key] : undefined;
    const loading = active && (!ready || Boolean(key && !entry));
    const days = period ? getPeriodDays(period)[weekday ? 0 : 1] : 1;

    useEffect(() => {
        if (!active || (key && cache[key])) return;
        const controller = new AbortController(), params = new URLSearchParams({ Mode: mode, ...(period ? { Period: period } : {}) });
        if (line) params.set("Line", line);
        if (service && direction) { params.set("Service", service); params.set("Direction", String(direction)); }
        origins.forEach(row => params.append("Origin", row.code));
        dests.forEach(row => params.append("Destination", row.code));
        fetch(`/api/od-volume?${params}`, { signal: controller.signal })
            .then(response => response.json() as Promise<{ periods: string[]; period: string } & Entry>)
            .then(({ periods: list, period: current, data, weighted, segments, capacity }) => {
                setPeriods(list);
                if (current) {
                    setPeriod(current);
                    setCache(prev => ({ ...prev, [`${current}|${scope}`]: { data, weighted, segments, capacity } }));
                }
            })
            .catch(error => {
                if (error?.name === "AbortError") return;
                console.error(error);
                if (key) setCache(prev => ({ ...prev, [key]: { data: {} } }));
            })
            .finally(() => { if (!controller.signal.aborted) setReady(true); });
        return () => controller.abort();
    }, [active, cache, dests, direction, key, line, mode, origins, period, scope, service]);

    return {
        periods, period, setPeriod, day, setDay, hour, setHour, weekday, setWeekday, estimated, setEstimated,
        canEstimate: Boolean(entry?.weighted || entry?.segments), loading, days,
        data: estimated && entry?.weighted ? entry.weighted : entry?.data,
        segments: entry?.segments, capacity: entry?.capacity, selected, setSelected, flow, setFlow,
    };
}

export type VolumeStateType = ReturnType<typeof useVolumeData>;
