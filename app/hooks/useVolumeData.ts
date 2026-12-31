import { useEffect, useState } from "react";

import holidays from "../assets/holidays.json";
import { getCache, setCache } from "../lib/cache";

import type { Position } from "geojson";
import type { VolumeMapType, VolumeModeType } from "../types";

type Cap = [number[], number[]] | Record<string, [number[], number[]]>;
type Meta = { codes?: string; name: string; coordinates: Position };
type Entry = {
    data: VolumeMapType; weighted?: VolumeMapType; segments?: Record<string, [number[], number[]]>;
    capacity?: Cap; nodes?: Record<string, Meta>;
};

export function useVolumeData({
    active, mode, origins = [], dests = [], node, line, service, direction,
}: {
    active: boolean;
    mode: VolumeModeType;
    origins?: { code: string }[];
    dests?: { code: string }[];
    node?: string[];
    line?: string;
    service?: string;
    direction?: number;
}) {
    const saved = getCache<string[]>(`pv:periods:${mode}`);
    const [periods, setPeriods] = useState<string[]>(() => saved ?? []);
    const [period, setPeriod] = useState(() => saved?.at(-1) ?? ""), [day, setDay] = useState(false);
    const [hour, setHour] = useState(() => new Date().getHours()), [weekday, setWeekday] = useState(() => ![0, 6].includes(new Date().getDay()));
    const [estimated, setEstimated] = useState(true);
    const [ready, setReady] = useState(() => Boolean(saved)), [, setTick] = useState(0);
    const [selected, setSelected] = useState<string | number | null>(null), [flow, setFlow] = useState<"from" | "to">("from");
    const scope = node?.length
        ? `N:${node.join(",")}`
        : `${origins.map(r => r.code).join(",")}|${dests.map(r => r.code).join(",")}`
            + (line ? `|L:${line}` : service ? `|S:${service}:${direction ?? ""}` : "");
    const key = period ? `pv:${mode}:${period}|${scope}` : "";
    const entry = key ? getCache<Entry>(key) : undefined;
    const loading = active && (!ready || Boolean(key && !entry));
    let days = 1;
    if (period) {
        const year = Number(period.slice(0, 4)), month = Number(period.slice(4));
        const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
        let off = 0;
        for (let date = 1; date <= total; date++) {
            const dow = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
            if (!dow || dow === 6 || holidays.includes(`${period.slice(0, 4)}-${period.slice(4)}-${String(date).padStart(2, "0")}`)) off++;
        }
        days = weekday ? total - off : off;
    }

    useEffect(() => {
        if (!active || (key && getCache<Entry>(key))) return;
        const controller = new AbortController(), params = new URLSearchParams({ Mode: mode, ...(period ? { Period: period } : {}) });
        if (node?.length) node.forEach(code => params.append("Node", code));
        else {
            if (line) params.set("Line", line);
            if (service && direction) { params.set("Service", service); params.set("Direction", String(direction)); }
            origins.forEach(row => params.append("Origin", row.code));
            dests.forEach(row => params.append("Destination", row.code));
        }
        fetch(`/api/od-volume?${params}`, { signal: controller.signal })
            .then(response => response.json() as Promise<{ periods: string[]; period: string } & Entry>)
            .then(({ periods: list, period: current, data, weighted, segments, capacity, nodes }) => {
                setPeriods(setCache(`pv:periods:${mode}`, list));
                if (current) {
                    setPeriod(current);
                    setCache(`pv:${mode}:${current}|${scope}`, { data, weighted, segments, capacity, nodes });
                    setTick(value => value + 1);
                }
            })
            .catch(error => {
                if (error?.name === "AbortError") return;
                console.error(error);
                if (key) { setCache(key, { data: {} }); setTick(value => value + 1); }
            })
            .finally(() => { if (!controller.signal.aborted) setReady(true); });
        return () => controller.abort();
    }, [active, dests, direction, key, line, mode, node, origins, period, scope, service]);

    return {
        periods, period, setPeriod, day, setDay, hour, setHour, weekday, setWeekday, estimated, setEstimated,
        canEstimate: Boolean(entry?.weighted || entry?.segments), loading, days,
        data: estimated && entry?.weighted ? entry.weighted : entry?.data,
        segments: entry?.segments, capacity: entry?.capacity, nodes: entry?.nodes, selected, setSelected, flow, setFlow,
    };
}

export type VolumeStateType = ReturnType<typeof useVolumeData>;
