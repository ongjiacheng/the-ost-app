import busPackage from "../../assets/bus_package.json";
import busType from "../../assets/bus_type.json";
import type { ThemeColors } from "../transport";
import type { BusService } from "./types";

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
