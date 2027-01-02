import { useMemo, useState } from "react";
import { buildStopRows, buildStopSchedule } from "../../lib/beta/bus/timings";
import { getDayType } from "../../lib/time";
import { useClock } from "../useClock";
import type { BusArrival, StopIndex } from "../../lib/bus/types";

export function useStopTimings(stop: Pick<StopIndex, "code" | "schedules">, now: number, services: BusArrival["Services"] | undefined) {
    const [selection, setWeekly] = useState<boolean>(), time = useClock(now);
    const rows = useMemo(() => services && buildStopRows(services, stop.schedules), [services, stop]);
    const available = rows?.some(row => row.arrivals.length), weekly = selection ?? (services !== undefined && !available);
    const schedules = useMemo(() => weekly ? buildStopSchedule(stop) : [], [weekly, stop]);
    return { time, rows, available, weekly, schedules, current: getDayType(time, 3), setWeekly };
}
