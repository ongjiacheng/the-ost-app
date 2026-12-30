import { formatClock, getDayType } from "./time";

import type { BusArrivalType, BusServiceType, BusStopType, ThemeColorsType } from "../types";

export const busLoadMap: Record<string, { label: string; color: "success" | "warning" | "error" }> = {
    SEA: { label: "Low", color: "success" }, SDA: { label: "Medium", color: "warning" }, LSD: { label: "High", color: "error" },
};

export const busThemeMap: Record<string, ThemeColorsType> = {
    SBST: { light: "#792585", dark: "#B669B2" }, SMRT: { light: "#CB2C21", dark: "#E06F69" },
    TTS: { light: "#429450", dark: "#87CC93" }, GAS: { light: "#EBBB44", dark: "#F5EB80" },
};

export const busTypeMap: Record<string, string> = { SD: "Single", DD: "Double", BD: "Bendy" };

export function estimateBusDuration(stops: number, distance: number) {
    return stops + 2 * distance - 0.008 * distance ** 2;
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

export function groupBusServices(services: string[]): string[][] {
    const groups = new Map<string, string[]>();
    for (const service of new Set(services)) {
        const number = service.match(/^\d+/)?.[0] ?? service;
        (groups.get(number) ?? groups.set(number, []).get(number)!).push(service);
    }
    return [...groups.values()].map(group => group.sort());
}

export async function getBusPositions(
    stops: BusStopType[], service: BusServiceType, signal: AbortSignal, now = Date.now()
): Promise<{ eta: number; lng: number; lat: number; type: string; load: string; code: string; name: string }[] | null> {
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
    const values = (service[
        "06:30" <= time && time <= "08:30" ? "AM_Peak_Freq"
            : "08:30" < time && time <= "17:00" ? "AM_Offpeak_Freq"
                : "17:00" < time && time <= "19:00" ? "PM_Peak_Freq" : "PM_Offpeak_Freq"
    ].match(/\d+/g) ?? []).map(Number).filter(value => value > 0);
    const spacing = Math.min(7.5, Math.max(1.5, 0.375 * (values.length ? Math.min(...values) : 15)));
    const start = stops.length > 1 ? stops.length - 2 : 0, sampled: BusStopType[] = [stops[start]];
    for (let i = start - 1; i > 0; i--) if (sampled.at(-1)!.Distance - stops[i].Distance >= spacing) sampled.push(stops[i]);
    if (stops.length > 1 && sampled.at(-1)!.Distance > spacing && sampled.at(-1) !== stops[1]) sampled.push(stops[1]);
    sampled.reverse();

    const settled = await Promise.allSettled(sampled.map(stop =>
        fetch(`/api/bus-arrival?BusStopCode=${stop.BusStopCode}&ServiceNo=${stop.ServiceNo}${stop.ServiceSuffix}`, { signal })
            .then(response => {
                if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                return response.json() as Promise<BusArrivalType>;
            })
            .catch(error => {
                if (!signal.aborted) console.error(`Failed to fetch bus arrivals for ${stop.BusStopCode}`, error);
                throw error;
            })
    ));
    if (settled.every(item => item.status === "rejected")) return null;

    const groups = settled.flatMap((result, index) => {
        const svc = result.status === "fulfilled" ? result.value.Services?.[0] : undefined;
        if (!svc) return [];
        const stop = sampled[index], visits = stops.filter(item => item.BusStopCode === stop.BusStopCode);
        const buses = [svc.NextBus, svc.NextBus2, svc.NextBus3].flatMap(bus => {
            const eta = Date.parse(bus?.EstimatedArrival ?? "");
            if (!bus || !Number.isFinite(eta)) return [];
            if (bus.OriginCode && service.OriginCode && bus.OriginCode !== service.OriginCode) return [];
            if (bus.DestinationCode && service.DestinationCode && bus.DestinationCode !== service.DestinationCode) return [];
            if (visits.length > 1 && bus.VisitNumber && Number(bus.VisitNumber) !== visits.indexOf(stop) + 1) return [];
            return [{
                eta, lng: parseFloat(bus.Longitude), lat: parseFloat(bus.Latitude),
                type: bus.Type, load: bus.Load, code: stop.BusStopCode, name: stop.BusStopName,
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
