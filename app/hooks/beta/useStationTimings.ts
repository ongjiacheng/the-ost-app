import { useMemo, useState } from "react";
import { buildStationSchedules } from "../../lib/beta/train/timings";
import { useClock } from "../useClock";
import { useTrainCrowd } from "./useTrainCrowd";
import type { DailyTimingRow } from "../../lib/beta/train/timings";

export type TrainSelection = { code: string; trip: number; run: number; departure: number };

export function useStationTimings(station: { codes: string[]; lines: string[]; timings: DailyTimingRow[] }, now: number) {
    const time = useClock(now), [selection, setWeekly] = useState<boolean>();
    const [selected, setSelected] = useState<TrainSelection | null>(null), crowd = useTrainCrowd(station.lines);
    const schedules = useMemo(() => buildStationSchedules(station, time), [station, time]);
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length));
    return { time, selected, setSelected, crowd, schedules, weekly, setWeekly };
}
