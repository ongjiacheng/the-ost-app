import holidays from "../assets/holidays.json";

import type { BusArrivalType, BusServiceType, BusStopType } from "../types";

export function formatArrival(estimated: number, now: number): string {
    const seconds = Math.ceil((estimated - now) / 1000);
    return seconds <= 0
        ? "Now"
        : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`.padStart(5, "0");
}

export function formatBusTime(clock?: string): string {
    const value = clock?.replace(":", "") ?? "";
    return /^\d{4}$/.test(value) ? `${value.slice(0, 2)}:${value.slice(2)}` : "—";
}

export function getBusDayType(ms: number): "WD" | "SAT" | "SUN" {
    const day = new Date(ms + (8 - 3) * 3_600_000);
    if (!day.getUTCDay() || holidays.includes(day.toISOString().slice(0, 10))) return "SUN";
    return day.getUTCDay() === 6 ? "SAT" : "WD";
}

export function sampleBusStops(stops: BusStopType[], service: BusServiceType, now = Date.now()): BusStopType[] {
    const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(now);
    const values = (service[
        "06:30" <= time && time <= "08:30" ? "AM_Peak_Freq"
            : "08:30" < time && time <= "17:00" ? "AM_Offpeak_Freq"
                : "17:00" < time && time <= "19:00" ? "PM_Peak_Freq" : "PM_Offpeak_Freq"
    ].match(/\d+/g) ?? []).map(Number).filter(value => value > 0);
    const spacing = Math.min(7.5, Math.max(1.5, 0.375 * (values.length ? Math.min(...values) : 15)));
    const start = stops.length > 1 ? stops.length - 2 : 0;
    const sampled: BusStopType[] = [stops[start]];
    for (let i = start - 1; i > 0; i--) {
        if (sampled.at(-1)!.Distance - stops[i].Distance >= spacing) sampled.push(stops[i]);
    }
    if (stops.length > 1 && sampled.at(-1)!.Distance > spacing && sampled.at(-1) !== stops[1]) sampled.push(stops[1]);
    return sampled.reverse();
}

export function stitchBusArrivals(
    stops: BusStopType[],
    sampled: BusStopType[],
    arrivals: (BusArrivalType | undefined)[],
    service: BusServiceType
): { eta: number; lng: number; lat: number; type: string; load: string; code: string; name: string }[] {
    const groups = arrivals.flatMap((arrival, index) => {
        const svc = arrival?.Services?.[0];
        if (!svc) return [];
        const stop = sampled[index];
        const visits = stops.filter(s => s.BusStopCode === stop.BusStopCode);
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
        const prev = groups[r - 1].buses;
        const next = groups[r].buses;
        let overlap = 0;
        for (let k = Math.min(prev.length, next.length); k >= 1; k--) {
            const offset = next.length - k;
            if (prev.slice(0, k).every((a, i) => {
                const b = next[offset + i];
                if (a.type && b.type && a.type !== b.type) return false;
                if ((b.eta - a.eta) / 60_000 < groups[r].stop.Distance - groups[r - 1].stop.Distance - 1) return false;
                if (i > 0 && Math.abs((b.eta - next[offset + i - 1].eta) - (a.eta - prev[i - 1].eta)) > 180_000) return false;
                return !a.lng || !a.lat || !b.lng || !b.lat || Math.hypot(b.lng - a.lng, b.lat - a.lat) < 0.005;
            })) {
                overlap = k;
                break;
            }
        }
        for (let i = 0; i < overlap; i++) {
            if (prev[i].lng && prev[i].lat) stitched[stitched.length - overlap + i] = prev[i];
        }
        stitched.push(...prev.slice(overlap));
    }

    return stitched.filter(bus => bus.lng && bus.lat);
}
