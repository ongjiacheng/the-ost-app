import { getDayType } from "../../time";
import type { PlaybackStatus, Timecode } from "../../video";
import type { BusCall, BusService, BusStop } from "../../bus/types";

export function estimateBusDuration(stops: number, distance: number) {
    return stops + 2 * distance - 0.008 * distance ** 2;
}

export function buildBusCalls(stops: BusStop[], direction: number, times: Timecode[] = []): BusCall[] {
    const visits = new Map<string, number>(), clocks = new Map(times.map(row => [row.code, row.time]));
    const route = stops.filter(stop => stop.Direction === direction).sort((a, b) => a.StopSequence - b.StopSequence);
    const counts = new Map<string, number>();
    for (const { BusStopCode: code } of route) counts.set(code, (counts.get(code) ?? 0) + 1);
    return route.map((stop, id) => {
        const code = stop.BusStopCode, visit = (visits.get(code) ?? 0) + 1;
        visits.set(code, visit);
        return {
            ...stop, id, code, name: stop.BusStopName, coordinates: [stop.Longitude, stop.Latitude],
            visit, repeated: counts.get(code)! > 1, time: clocks.get(code)?.[visit - 1],
        };
    });
}

export function resolveBusCall(stops: BusStop[], params: URLSearchParams) {
    return stops.filter(stop => stop.BusStopCode === params.get("stop"))[Math.max(0, Number(params.get("visit") || 1) - 1)];
}

export function selectBusDirection(routes: BusStop[], services: BusService[], params: URLSearchParams, now: number, target?: BusStop) {
    if (services.length === 1) return services[0].Direction;
    if (target?.Direction) return target.Direction;
    const param = services.find(item => item.Direction === Number(params.get("direction")))?.Direction;
    if (param) return param;
    const prefix = getDayType(now, 3), day = new Date(now + 5 * 3_600_000), mins = day.getUTCHours() * 60 + day.getUTCMinutes();
    const active = (dir: number) => routes.some(stop => {
        if (stop.Direction !== dir) return false;
        const a = stop[`${prefix}_FirstBus`], b = stop[`${prefix}_LastBus`];
        if (!/^([01]\d|2[0-3])[0-5]\d$/.test(a) || !/^([01]\d|2[0-3])[0-5]\d$/.test(b)) return false;
        const first = ((+a.slice(0, 2) + 21) % 24) * 60 + +a.slice(2), last = ((+b.slice(0, 2) + 21) % 24) * 60 + +b.slice(2);
        return first <= last ? mins >= first && mins <= last : mins >= first || mins <= last;
    });
    return !active(1) && active(2) ? 2 : 1;
}

export function buildBusStatuses(route: Pick<BusCall, "time">[], time: number): PlaybackStatus[] {
    let earliest = Infinity, next: number | null = null;
    const statuses: PlaybackStatus[] = [];
    route.forEach(({ time: at }, index) => {
        statuses.push(at !== undefined && at + 3 <= time ? "previous" : "later");
        if (at !== undefined && at + 3 > time && at < earliest) [earliest, next] = [at, index];
    });
    if (next !== null) statuses[next] = time >= earliest ? "current" : "next";
    return statuses;
}
