import holidays from "../assets/holidays.json";

import type { TrainScheduleType } from "../types";

const OFFSET = 28_800;
const DAY = 86_400;

export function formatClock(seconds: number, pad = false): string {
    const text = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;
    return pad ? text.padStart(5, "0") : text;
}

export function formatSgtTime(ms: number): string {
    return new Date(ms + OFFSET * 1000).toISOString().slice(11, 16);
}

export function getDayType(ms: number, cutoff = 0): "WD" | "SAT" | "SUN" {
    const day = new Date(ms + (8 - cutoff) * 3_600_000);
    if (!day.getUTCDay() || holidays.includes(day.toISOString().slice(0, 10))) return "SUN";
    return day.getUTCDay() === 6 ? "SAT" : "WD";
}

export function getSgtMidnight(now: number, offset = 0): number {
    return Math.floor((now + OFFSET) / DAY + offset) * DAY - OFFSET;
}

export function getActiveServices(calendar: TrainScheduleType["calendar"], midnight: number): Set<string> {
    const date = new Date((midnight + OFFSET) * 1000);
    const iso = date.toISOString().slice(0, 10);
    const day = iso.replaceAll("-", "");
    const weekday = holidays.includes(iso) ? 0 : date.getUTCDay();
    const active = new Set<string>();
    for (const [id, service] of Object.entries(calendar)) {
        if (service.exceptions[day] ?? (day >= service.start && day <= service.end && service.days[weekday])) active.add(id);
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
