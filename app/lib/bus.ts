import busPackage from "../assets/bus_package.json";
import busType from "../assets/bus_type.json";
import type { CallRef } from "./transport";
import type { FeatureCollection, Point, Position } from "geojson";
import { getDayType, formatClock } from "./time";
import type { Timecode, PlaybackStatus } from "./video";
import { compareNumeric } from "./format";
import { buildSearchMatch } from "./search";

export { busPackage, busType };

export const busCode = /^(\d+)([A-Za-z]?)$/;

export function formatBusRoute(service: BusService) {
    const { OriginName: origin, LoopDesc: loop, DestinationName: destination } = service;
    return `${origin} ${loop ? "↺" : "→"} ${loop || destination}`;
}

export function getBusType(code: string) {
    return busType.find(item => item.services.flat().includes(code));
}

export const busLoadMap: Record<string, { label: string; color: "success" | "warning" | "error" }> = {
    SEA: { label: "Low", color: "success" }, SDA: { label: "Medium", color: "warning" }, LSD: { label: "High", color: "error" },
};

export const busThemeMap: Record<string, string> = {
    SBST: "#792585", SMRT: "#CB2C21", TTS: "#429450", GAS: "#EBBB44",
};

export const busTypeMap: Record<string, string> = { SD: "Single", DD: "Double", BD: "Bendy" };

export function groupBusServices(services: string[]): string[][] {
    const groups = new Map<string, string[]>();
    for (const service of new Set(services)) {
        const number = service.match(/^\d+/)?.[0] ?? service;
        (groups.get(number) ?? groups.set(number, []).get(number)!).push(service);
    }
    return [...groups.values()].map(group => group.sort());
}

export type BusArrival = {
    "odata.metadata": string;
    BusStopCode: string;
    Services: Array<{ ServiceNo: string; Operator: string; } & Record<"NextBus" | "NextBus2" | "NextBus3", {
        OriginCode: string;
        DestinationCode: string;
        EstimatedArrival: string;
        Monitored: number;
        Latitude: string;
        Longitude: string;
        VisitNumber: string;
        Load: string;
        Feature: string;
        Type: string;
    }>>;
};

export type BusDatamall = {
    stop: { BusStopCode: string; Latitude: number; Longitude: number; RoadName: string; Description: string; };
    route: {
        BusStopCode: string;
        ServiceNo: string;
        Direction: number;
        Distance: number;
        Operator: string;
        StopSequence: number;
        WD_FirstBus: string;
        WD_LastBus: string;
        SAT_FirstBus: string;
        SAT_LastBus: string;
        SUN_FirstBus: string;
        SUN_LastBus: string;
    };
    service: {
        AM_Offpeak_Freq: string;
        AM_Peak_Freq: string;
        Category: string;
        DestinationCode: string;
        Direction: number;
        LoopDesc: string;
        Operator: string;
        OriginCode: string;
        PM_Offpeak_Freq: string;
        PM_Peak_Freq: string;
        ServiceNo: string;
    };
};

export type BusStop = Omit<BusDatamall["stop"], "Description">
    & Omit<BusDatamall["route"], "ServiceNo">
    & {
        AltSvcNo: number[]; AltSvcSuffix: string[]; BusStopName: string; ServiceNo: number;
        ServiceSuffix: string; StnCode: string[]; StnExit: string[]; StnName: string[];
    };

export type BusService = BusDatamall["service"] & { OriginName: string; DestinationName: string; };

export type BusRoute = { services: BusService[]; stops: BusStop[]; };

export type BusGeoJson = FeatureCollection<Point, { code: string; name: string; road: string; services: string[]; }>;

export type StopIndex = {
    schedules?: Record<string, (Pick<BusStop, `${"WD" | "SAT" | "SUN"}_${"First" | "Last"}Bus`>
        & { origin?: string; destination?: string; label?: string; hidden?: boolean })[]>;
    code: string;
    name: string;
    road: string;
    coordinates: Position;
    services: string[];
    nearby: { code: string; name: string; exits: string[]; points: { code: string; coordinates: Position }[] }[];
    routes: { service: string; direction: number; distance: number; origin: Position; endpoint?: "start" | "end" }[];
    roads: { name: string; services: string[] }[];
    stations: { code: string; name: string; services: string[]; points?: StopIndex["nearby"][number]["points"] }[];
};

export type BusCall = BusStop & CallRef & { visit: number; repeated: boolean; time?: number };
export type BusPosition = { eta: number; lng: number; lat: number; type: string; load: string; code: string; name: string };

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

export function formatBusArrival(
    estimated: number, now: number, index?: number, total?: number,
    schedule?: Partial<Record<`${"WD" | "SAT" | "SUN"}_${"First" | "Last"}Bus`, string>>
): string {
    const seconds = Math.ceil((estimated - now) / 1000);
    if (schedule && index !== undefined && total !== undefined && ((seconds - 1) % 4 + 4) % 4 >= 2 && (index === 0 || index === total - 1)) {
        const prefix = getDayType(estimated, 3), day = new Date(estimated + (8 - 3) * 3_600_000);
        for (const kind of ["First", "Last"] as const) {
            if (index !== (kind === "First" ? 0 : total - 1)) continue;
            const hhmm = schedule[`${prefix}_${kind}Bus`]?.replace(":", "");
            if (!hhmm || !/^([01]\d|2[0-3])[0-5]\d$/.test(hhmm)) continue;
            const scheduled = ((+hhmm.slice(0, 2) + 24 - 3) % 24 * 60 + +hhmm.slice(2)) * 60_000;
            const delay = day.getTime() % 86_400_000 - scheduled;
            if (kind === "First" ? delay <= 300_000 : delay >= -300_000) return kind;
        }
    }
    return seconds <= 0 ? "Now" : formatClock(seconds, true);
}

export function formatBusMeta(type?: string, load?: string): string {
    return [
        type && busTypeMap[type] && `${busTypeMap[type]}${type === "BD" ? "" : " Deck"}`,
        load && busLoadMap[load] && `${busLoadMap[load].label} Load`,
    ].filter(Boolean).join(" | ");
}

export function getBusPredictions(service: BusArrival["Services"][number]) {
    return [service.NextBus, service.NextBus2, service.NextBus3];
}

export function buildStopSchedule(stop: Pick<StopIndex, "code" | "schedules">) {
    const { code } = stop;
    return Object.entries(stop.schedules ?? {}).map(([service, rows]) => [
        service,
        rows.filter((row, i) => !row.hidden && (
            row.destination !== code || i !== rows.findLastIndex(item => item.origin === row.origin && item.destination === code)
        )),
    ] as const).filter(([, rows]) => rows.length).sort(([a], [b]) => compareNumeric(a, b));
}

export function buildStopRows(services: BusArrival["Services"], schedules: StopIndex["schedules"]) {
    return services.flatMap(service => {
        const rows = schedules?.[service.ServiceNo] ?? [];
        const arrivals = getBusPredictions(service)
            .filter(bus => Number.isFinite(Date.parse(bus?.EstimatedArrival)))
            .map(bus => {
                const visits = [...rows.entries()].filter(([, row]) =>
                    row.origin === bus.OriginCode && row.destination === bus.DestinationCode
                );
                const match = rows.length === 1 ? [0, rows[0]] as const : visits.length === 1 ? visits[0]
                    : visits.slice(0, -1).some(([, row]) => row.hidden) ? undefined : visits[Number(bus.VisitNumber) - 1];
                return { bus, schedule: match?.[1], visit: (match?.[0] ?? 0) + 1 };
            });
        if (!arrivals.length || arrivals.some(item => !item.schedule?.label)) {
            return [{ service, label: undefined, arrivals }];
        }
        return rows.flatMap(row => {
            const group = arrivals.filter(item => item.schedule === row);
            return group.length ? [{ service, label: row.label, arrivals: group }] : [];
        });
    });
}

export function sampleBusStops(stops: BusCall[], service: BusService, now: number) {
    if (!stops.length) return [];
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
    const values = (service[
        "06:30" <= time && time <= "08:30" ? "AM_Peak_Freq"
            : "08:30" < time && time <= "17:00" ? "AM_Offpeak_Freq"
                : "17:00" < time && time <= "19:00" ? "PM_Peak_Freq" : "PM_Offpeak_Freq"
    ].match(/\d+/g) ?? []).map(Number).filter(value => value > 0);
    const spacing = Math.min(7.5, Math.max(1.5, 0.375 * (values.length ? Math.min(...values) : 15)));
    const start = stops.length > 1 ? stops.length - 2 : 0, sampled: BusCall[] = [stops[start]];
    for (let i = start - 1; i > 0; i--) if (sampled.at(-1)!.Distance - stops[i].Distance >= spacing) sampled.push(stops[i]);
    if (stops.length > 1 && sampled.at(-1)!.Distance > spacing && sampled.at(-1) !== stops[1]) sampled.push(stops[1]);
    return sampled.reverse();
}

export function buildBusPositions(
    sampled: BusCall[], service: BusService, settled: PromiseSettledResult<BusArrival>[]
): BusPosition[] | null {
    if (settled.every(item => item.status === "rejected")) return null;

    const groups = settled.flatMap((result, index) => {
        const svc = result.status === "fulfilled" ? result.value.Services?.[0] : undefined;
        if (!svc) return [];
        const stop = sampled[index];
        const buses = getBusPredictions(svc).flatMap(bus => {
            const eta = Date.parse(bus?.EstimatedArrival ?? "");
            if (!bus || !Number.isFinite(eta)) return [];
            if (bus.OriginCode && service.OriginCode && bus.OriginCode !== service.OriginCode) return [];
            if (bus.DestinationCode && service.DestinationCode && bus.DestinationCode !== service.DestinationCode) return [];
            if (stop.repeated && bus.VisitNumber && Number(bus.VisitNumber) !== stop.visit) return [];
            return [{
                eta, lng: parseFloat(bus.Longitude), lat: parseFloat(bus.Latitude),
                type: bus.Type, load: bus.Load, code: stop.code, name: stop.name,
            }];
        }).sort((a, b) => a.eta - b.eta);
        return buses.length ? [{ stop, buses }] : [];
    });

    const stitched = groups.length ? [...groups.at(-1)!.buses] : [];
    for (let r = groups.length - 1; r > 0; r--) {
        const [prev, next] = [groups[r - 1].buses, groups[r].buses];
        let overlap = 0;
        for (let k = Math.min(prev.length, next.length); k >= 1; k--) {
            const offset = next.length - k;
            if (prev.slice(0, k).every((a, i) => {
                const b = next[offset + i];
                if (a.type && b.type && a.type !== b.type) return false;
                if ((b.eta - a.eta) / 60_000 < groups[r].stop.Distance - groups[r - 1].stop.Distance - 1) return false;
                if (i > 0 && Math.abs((b.eta - next[offset + i - 1].eta) - (a.eta - prev[i - 1].eta)) > 180_000) return false;
                return !a.lng || !a.lat || !b.lng || !b.lat || Math.hypot(b.lng - a.lng, b.lat - a.lat) < 0.005;
            })) { overlap = k; break; }
        }
        for (let i = 0; i < overlap; i++) if (prev[i].lng && prev[i].lat) stitched[stitched.length - overlap + i] = prev[i];
        stitched.push(...prev.slice(overlap));
    }
    return stitched.filter(bus => bus.lng && bus.lat);
}

const operators: Record<string, string> = { SBST: "SBS Transit", SMRT: "SMRT Buses", TTS: "Tower Transit", GAS: "Go-Ahead" };
const aliases = new Map(Object.entries(operators).map(([id, name]) => [name.toLowerCase(), id]));
const services = new Map(busPackage.flatMap(pack => pack.services.flat().filter(Boolean).map(code => [
    code.toUpperCase(), aliases.get(pack.operator.trim().toLowerCase()),
] as const)));

export function getBusOperator(code: string, operator?: string) {
    const key = operator?.trim().toUpperCase(), service = code.trim().toUpperCase();
    return (key && operators[key] ? key : aliases.get(operator?.trim().toLowerCase() ?? ""))
        ?? services.get(service) ?? services.get(service.replace(/[A-Z]$/, ""));
}

const busOperator = Object.values(operators).map(name => {
    const list = busPackage.filter(pack => pack.operator === name)
        .flatMap(pack => pack.services.flat().filter((code): code is string => Boolean(code)))
        .sort(compareNumeric);
    return { name, services: Array.from({ length: Math.ceil(list.length / 8) }, (_, i) => list.slice(i * 8, (i + 1) * 8)) };
});

export function formatBusDescription(code: string, service: BusService, routes: BusStop[]) {
    const operator = operators[service.Operator] ?? busPackage.find(item => item.services.flat().includes(code))?.operator ?? service.Operator;
    const stops = routes.filter(stop => stop.Direction === service.Direction).sort((a, b) => a.StopSequence - b.StopSequence);
    const distance = stops.length ? Number((stops.at(-1)!.Distance - stops[0].Distance).toFixed(1)) : 0;
    const duration = stops.length ? Math.max(5, Math.round(estimateBusDuration(stops.length, distance) / 5) * 5) : 0;
    const name = [getBusType(code)?.type, "Service", code].filter(Boolean).join(" ");
    const path = service.OriginName && (service.LoopDesc || service.DestinationName)
        ? service.LoopDesc ? `runs from ${service.OriginName} to ${service.LoopDesc} in a loop`
            : `runs between ${service.OriginName} and ${service.DestinationName}` : "operates in Singapore";
    return (operator ? `Operated by ${operator}, ` : "") + `${name} ${path}`
        + (stops.length ? `, covering ${stops.length} stops over ${distance} kilometres in about ${duration} minutes.` : ".");
}

export function buildBusBrowse(view: "type" | "package" | "operator", hash: string, search: string) {
    const groups: { name: string; services: (string | null)[][]; operator?: string; depot?: string }[] =
        view === "package" ? busPackage : view === "operator" ? busOperator : busType;
    const group = groups.find(item => hash === `${view}-${item.name}`)?.name ?? "";
    const rows = groups.filter(item => search.trim() || !group || item.name === group).map(item => {
        if (!search.trim()) return item;
        const matches = item.services.flat().filter((code): code is string => Boolean(code && buildSearchMatch(search, [code])));
        const width = Math.max(1, ...item.services.map(row => row.length));
        return { ...item, services: Array.from({ length: Math.ceil(matches.length / width) }, (_, i) => matches.slice(i * width, (i + 1) * width)) };
    }).filter(item => item.services.length);
    return { groups, group, rows };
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

export function buildCallArrivals(call: BusCall, service: BusService, arrival: BusArrival | null | undefined) {
    if (!arrival) return arrival;
    const row = arrival.Services.find(item => item.ServiceNo === `${call.ServiceNo}${call.ServiceSuffix}`);
    return row ? getBusPredictions(row).filter(bus =>
        Number.isFinite(Date.parse(bus?.EstimatedArrival))
        && (!service.OriginCode || bus.OriginCode === service.OriginCode)
        && (!service.DestinationCode || bus.DestinationCode === service.DestinationCode)
        && (!call.repeated || Number(bus.VisitNumber || 1) === call.visit)
    ) : [];
}
