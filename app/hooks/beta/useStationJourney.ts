import { useEffect, useMemo, useRef } from "react";
import { collectTrainLegs } from "../../lib/train/runs";
import { getTrainFocus } from "../../lib/beta/train/timings";
import type { TrainPattern } from "../../lib/train/types";
import type { TrainSelection } from "./useStationTimings";

export function useStationJourney(selected: TrainSelection | null, trips: TrainPattern[], time: number) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = useMemo(
        () => selected ? collectTrainLegs(trips, selected.trip, selected.run, selected.code, selected.departure) : undefined,
        [selected, trips]
    );
    useEffect(() => {
        if (!selected) return;
        const frame = requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" }));
        return () => cancelAnimationFrame(frame);
    }, [selected]);
    return { anchor, data, active: data ? getTrainFocus(data.legs, time) : undefined };
}
