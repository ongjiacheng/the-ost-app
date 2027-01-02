import { useEffect, useMemo, useState } from "react";
import { getCache, setCache } from "../lib/cache";
import { getDayType } from "../lib/time";
import type { Flow } from "../lib/transport";
import type { VolumeQuery, VolumeResult } from "../lib/volume";

export function useVolumeData<Q extends VolumeQuery>(active: boolean, query: Q) {
    const { mode } = query, saved = getCache<string[]>(`pv:periods:${mode}`);
    const [periods, setPeriods] = useState(saved), [period, setPeriod] = useState(() => saved?.at(-1) ?? "");
    const [day, setDay] = useState(false), [hour, setHour] = useState(() => new Date(Date.now() + 28_800_000).getUTCHours());
    const [weekday, setWeekday] = useState(() => getDayType(Date.now()) === "WD"), [estimated, setEstimated] = useState(true);
    const [failure, setFailure] = useState(""), [attempt, setAttempt] = useState(0);
    const [selected, setSelected] = useState<string | number | null>(null), [flow, setFlow] = useState<Flow>("from");
    const params = new URLSearchParams({ Mode: mode });
    if ("node" in query) query.node.forEach(code => params.append("Node", code));
    else {
        if (query.mode === "train") { if (query.line) params.set("Line", query.line); }
        else if (query.service && query.direction) { params.set("Service", query.service); params.set("Direction", String(query.direction)); }
        query.origins.forEach(code => params.append("Origin", code));
        query.dests.forEach(code => params.append("Destination", code));
    }
    const scope = params.toString(), key = period ? `${scope}&Period=${encodeURIComponent(period)}` : scope;
    const entry = period ? getCache<VolumeResult<Q>>(key) : undefined;
    const failed = !entry && failure === key, loading = active && !failed && !entry && (!periods || Boolean(period));
    const days = useMemo(() => {
        if (!period) return 1;
        const year = Number(period.slice(0, 4)), month = Number(period.slice(4)), total = new Date(Date.UTC(year, month, 0)).getUTCDate();
        let count = 0;
        for (let i = 1; i <= total; i++) if ((getDayType(Date.UTC(year, month - 1, i)) === "WD") === weekday) count++;
        return count;
    }, [period, weekday]);
    const filter = useMemo(() => ({ weekday, day, hour, days }), [weekday, day, hour, days]);

    useEffect(() => {
        if (!active || getCache(key)) return;
        const controller = new AbortController();
        fetch(`/api/od-volume?${key}`, { signal: controller.signal })
            .then(response => {
                if (!response.ok) throw new Error(`Volume request failed: ${response.status}`);
                return response.json() as Promise<VolumeResult<Q> & { periods: string[]; period: string }>;
            })
            .then(({ periods: list, period: current, ...result }) => {
                if (controller.signal.aborted) return;
                setFailure("");
                setPeriods(setCache(`pv:periods:${mode}`, list));
                if (current) {
                    setPeriod(current);
                    setCache(`${scope}&Period=${encodeURIComponent(current)}`, result);
                }
            })
            .catch(error => {
                if (controller.signal.aborted) return;
                console.error(error);
                setFailure(key);
            });
        return () => controller.abort();
    }, [active, key, mode, scope, attempt]);

    return {
        periods: periods ?? [], period, setPeriod, day, setDay, hour, setHour, weekday, setWeekday, estimated, setEstimated,
        canEstimate: Boolean(entry && ("weighted" in entry && entry.weighted || "segments" in entry && entry.segments)),
        data: estimated && entry && "weighted" in entry && entry.weighted ? entry.weighted : entry?.data,
        entry, filter, loading, failed, selected, setSelected, flow, setFlow,
        retry: () => { setFailure(""); setAttempt(value => value + 1); },
    };
}

export type VolumeState = ReturnType<typeof useVolumeData>;
