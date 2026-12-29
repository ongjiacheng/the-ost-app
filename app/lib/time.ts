import holidays from "../assets/holidays.json";

import type { TrainScheduleType } from "../types";

const SGT_OFFSET_SEC = 28_800;
const SGT_OFFSET_MS = SGT_OFFSET_SEC * 1000;
const DAY_SEC = 86_400;

export function getSgtMidnight(now: number, offset = 0): number {
    return Math.floor((now + SGT_OFFSET_SEC) / DAY_SEC + offset) * DAY_SEC - SGT_OFFSET_SEC;
}

export function formatSgtTime(ms: number): string {
    return new Date(ms + SGT_OFFSET_MS).toISOString().slice(11, 16);
}

export function getActiveServices(
    calendar: TrainScheduleType["calendar"],
    midnight: number
): Set<string> {
    const date = new Date((midnight + SGT_OFFSET_SEC) * 1000);
    const iso = date.toISOString().slice(0, 10);
    const day = iso.replaceAll("-", "");
    const weekday = holidays.includes(iso) ? 0 : date.getUTCDay();
    const active = new Set<string>();
    for (const [id, service] of Object.entries(calendar)) {
        if (service.exceptions[day] ?? (day >= service.start && day <= service.end && service.days[weekday])) {
            active.add(id);
        }
    }
    return active;
}

export function getPeriodDays(period: string): [number, number] {
    const year = Number(period.slice(0, 4));
    const month = Number(period.slice(4));
    const total = new Date(Date.UTC(year, month, 0)).getUTCDate();
    let off = 0;
    for (let day = 1; day <= total; day++) {
        const dow = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
        if (!dow || dow === 6 || holidays.includes(`${period.slice(0, 4)}-${period.slice(4)}-${String(day).padStart(2, "0")}`)) off++;
    }
    return [total - off, off];
}
