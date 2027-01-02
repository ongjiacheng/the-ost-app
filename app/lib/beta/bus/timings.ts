import { compareNumeric } from "../format";
import { formatClock, getDayType } from "../../time";
import { busLoadMap, busTypeMap } from "./catalog";
import type { BusArrival, BusCall, BusService, StopIndex } from "../../bus/types";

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
        type && busTypeMap[type] && `${busTypeMap[type]}${type === "BD" ? "" : " deck"}`,
        load && busLoadMap[load] && `${busLoadMap[load].label} load`,
    ].filter(Boolean).join(" | ");
}

export function busPredictions(service: BusArrival["Services"][number]) {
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
        const arrivals = busPredictions(service)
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
