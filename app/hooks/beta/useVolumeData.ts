import { useEffect, useMemo, useState } from "react";
import { getCache, setCache } from "../../lib/beta/cache";
import { getDayType, getSgtHour } from "../../lib/time";
import { countVolumeDays } from "../../lib/volume/counts";
import { encodeVolumeQuery, volumeKey } from "../../lib/volume/query";
import type { Flow } from "../../lib/transport";
import type { VolumeQuery, VolumeResult } from "../../lib/volume/types";

export function useVolumeData<Q extends VolumeQuery>(active: boolean, query: Q) {
    const { mode } = query;
    const saved = getCache<string[]>(`pv:periods:${mode}`);
    const [periods, setPeriods] = useState(saved);
    const [period, setPeriod] = useState(() => saved?.at(-1) ?? ""), [day, setDay] = useState(false);
    const [hour, setHour] = useState(() => getSgtHour(Date.now())), [weekday, setWeekday] = useState(() => getDayType(Date.now()) === "WD");
    const [estimated, setEstimated] = useState(true);
    const [failure, setFailure] = useState(""), [attempt, setAttempt] = useState(0);
    const [selected, setSelected] = useState<string | number | null>(null), [flow, setFlow] = useState<Flow>("from");
    const scope = encodeVolumeQuery(query), key = volumeKey(scope, period);
    const entry = period ? getCache<VolumeResult<Q>>(key) : undefined;
    const failed = !entry && failure === key;
    const loading = active && !failed && !entry && (!periods || Boolean(period));
    const days = useMemo(() => countVolumeDays(period, weekday), [period, weekday]);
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
                    setCache(volumeKey(scope, current), result);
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
