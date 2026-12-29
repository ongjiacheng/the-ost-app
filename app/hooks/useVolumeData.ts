import { useEffect, useState } from "react";

import { getPeriodDays } from "../lib/time";

import type { VolumeMapType, VolumeModeType } from "../types";

export function useVolumeData({
    active, mode, origins, dests,
}: {
    active: boolean;
    mode: VolumeModeType;
    origins: { code: string }[];
    dests: { code: string }[];
}) {
    const [periods, setPeriods] = useState<string[]>([]), [period, setPeriod] = useState(""), [day, setDay] = useState(false);
    const [hour, setHour] = useState(() => new Date().getHours()), [weekday, setWeekday] = useState(() => ![0, 6].includes(new Date().getDay()));
    const [ready, setReady] = useState(false), [cache, setCache] = useState<Record<string, VolumeMapType>>({});
    const [selected, setSelected] = useState<string | number | null>(null), [flow, setFlow] = useState<"from" | "to">("from");
    const scope = `${origins.map(r => r.code).join(",")}|${dests.map(r => r.code).join(",")}`;
    const key = period ? `${period}|${scope}` : "";
    const loading = active && (!ready || Boolean(key && !cache[key]));
    const days = period ? getPeriodDays(period)[weekday ? 0 : 1] : 1;

    useEffect(() => {
        if (!active || (key && cache[key])) return;
        const controller = new AbortController(), params = new URLSearchParams({ Mode: mode, ...(period ? { Period: period } : {}) });
        origins.forEach(row => params.append("Origin", row.code));
        dests.forEach(row => params.append("Destination", row.code));
        fetch(`/api/od-volume?${params}`, { signal: controller.signal })
            .then(response => response.json() as Promise<{ periods: string[]; period: string; data: VolumeMapType }>)
            .then(({ periods: list, period: current, data }) => {
                setPeriods(list);
                if (current) { setPeriod(current); setCache(prev => ({ ...prev, [`${current}|${scope}`]: data })); }
            })
            .catch(error => {
                if (error?.name === "AbortError") return;
                console.error(error);
                if (key) setCache(prev => ({ ...prev, [key]: {} }));
            })
            .finally(() => { if (!controller.signal.aborted) setReady(true); });
        return () => controller.abort();
    }, [active, cache, dests, key, mode, origins, period, scope]);

    return {
        periods, period, setPeriod, day, setDay, hour, setHour, weekday, setWeekday,
        loading, days, data: key ? cache[key] : undefined, selected, setSelected, flow, setFlow,
    };
}

export type VolumeStateType = ReturnType<typeof useVolumeData>;
