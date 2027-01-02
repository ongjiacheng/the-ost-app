import busPackage from "../../../assets/bus_package.json";
import busType from "../../../assets/bus_type.json";
import { buildSearchMatch } from "../search";
import type { ThemeColors } from "../../transport";
import { estimateBusDuration } from "./calls";
import type { BusService, BusStop } from "../../bus/types";

export { busPackage, busType };

const operators: Record<string, string> = { SBST: "SBS Transit", SMRT: "SMRT Buses", TTS: "Tower Transit", GAS: "Go-Ahead" };
const aliases = new Map(Object.entries(operators).map(([id, name]) => [name.toLowerCase(), id]));
const services = new Map(busPackage.flatMap(pack => pack.services.flat().filter(Boolean).map(code => [
    code.toUpperCase(), aliases.get(pack.operator.trim().toLowerCase()),
] as const)));

export const busCode = /^(\d+)([A-Za-z]?)$/;

export function getBusOperator(code: string, operator?: string) {
    const key = operator?.trim().toUpperCase(), service = code.trim().toUpperCase();
    return (key && operators[key] ? key : aliases.get(operator?.trim().toLowerCase() ?? ""))
        ?? services.get(service) ?? services.get(service.replace(/[A-Z]$/, ""));
}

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

export const busThemeMap: Record<string, ThemeColors> = {
    SBST: { light: "#792585", dark: "#B669B2" }, SMRT: { light: "#CB2C21", dark: "#E06F69" },
    TTS: { light: "#429450", dark: "#87CC93" }, GAS: { light: "#EBBB44", dark: "#F5EB80" },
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

export function buildBusTable(table: (string | null)[][], query: string) {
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

export function buildBusBrowse(view: string, operator: string | null, hash: string, search: string) {
    const groups = view === "package" ? busPackage.filter(pack => !operator || search.trim() || pack.operator === operator) : busType;
    const group = groups.find(item => hash === `${view}-${item.name}`)?.name ?? "";
    const rows = groups.filter(item => search.trim() || !group || item.name === group).map(item => ({
        ...item, services: buildBusTable(item.services, search),
    })).filter(item => item.services.length);
    return { groups, group, rows };
}
