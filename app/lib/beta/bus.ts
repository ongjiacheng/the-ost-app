import { estimateBusDuration } from "../bus/calls";
import { busPackage, busType, getBusType } from "../bus/catalog";
import { busPredictions } from "../bus/timings";
import { compareNumeric } from "../format";
import { buildSearchMatch } from "./browse";
import type { BusArrival, BusCall, BusService, BusStop } from "../bus/types";
import type { PlaybackStatus } from "../video";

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

function buildBusTable(table: (string | null)[][], query: string) {
    if (!query.trim()) return table;
    const matches = table.flat().filter((code): code is string => Boolean(code && buildSearchMatch(query, [code])));
    const width = Math.max(1, ...table.map(row => row.length));
    return Array.from({ length: Math.ceil(matches.length / width) }, (_, index) => matches.slice(index * width, (index + 1) * width));
}

export function formatBusDescription(code: string, service: BusService, routes: BusStop[]) {
    const operator = operators[service.Operator] ?? busPackage.find(item => item.services.flat().includes(code))?.operator ?? service.Operator;
    const stops = routes.filter(stop => stop.Direction === service.Direction).sort((a, b) => a.StopSequence - b.StopSequence);
    const distance = stops.length ? Number((stops.at(-1)!.Distance - stops[0].Distance).toFixed(1)) : 0;
    const duration = stops.length ? Math.max(5, Math.round(estimateBusDuration(stops.length, distance) / 5) * 5) : 0;
    const name = [getBusType(code)?.type, "Service", code].filter(Boolean).join(" ");
    const path = service.OriginName && (service.LoopDesc || service.DestinationName)
        ? service.LoopDesc ? `runs from ${service.OriginName} to ${service.LoopDesc} and back`
            : `runs between ${service.OriginName} and ${service.DestinationName}` : "operates in Singapore";
    return (operator ? `Operated by ${operator}, ` : "") + `${name} ${path}`
        + (stops.length ? `, plying ${stops.length} stops across ${distance} km in about ${duration} mins.` : ".");
}

export function buildBusBrowse(view: "type" | "package" | "operator", hash: string, search: string) {
    const groups: { name: string; services: (string | null)[][]; operator?: string; depot?: string }[] =
        view === "package" ? busPackage : view === "operator" ? busOperator : busType;
    const group = groups.find(item => hash === `${view}-${item.name}`)?.name ?? "";
    const rows = groups.filter(item => search.trim() || !group || item.name === group).map(item => ({
        ...item, services: buildBusTable(item.services, search),
    })).filter(item => item.services.length);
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
    return row ? busPredictions(row).filter(bus =>
        Number.isFinite(Date.parse(bus?.EstimatedArrival))
        && (!service.OriginCode || bus.OriginCode === service.OriginCode)
        && (!service.DestinationCode || bus.DestinationCode === service.DestinationCode)
        && (!call.repeated || Number(bus.VisitNumber || 1) === call.visit)
    ) : [];
}
