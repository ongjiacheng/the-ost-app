import holidays from "../assets/holidays.json";

const OFFSET = 28_800;
const DAY = 86_400;

export function formatClock(seconds: number, pad = false): string {
    const text = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds) % 60).padStart(2, "0")}`;
    return pad ? text.padStart(5, "0") : text;
}

export function formatTime(ms: number): string {
    return new Date(ms + OFFSET * 1000).toISOString().slice(11, 16);
}

export function getDayType(ms: number, cutoff = 0): "WD" | "SAT" | "SUN" {
    const day = new Date(ms + (8 - cutoff) * 3_600_000);
    if (!day.getUTCDay() || holidays.includes(day.toISOString().slice(0, 10))) return "SUN";
    return day.getUTCDay() === 6 ? "SAT" : "WD";
}

export function getSgtHour(ms: number) {
    return new Date(ms + OFFSET * 1000).getUTCHours();
}

export function getSgtMidnight(now: number, offset = 0): number {
    return Math.floor((now + OFFSET) / DAY + offset) * DAY - OFFSET;
}

export const columns = ["WD", "SAT", "SUN"] as const;
export const weekdays = { WD: "Mon–Fri", SAT: "Sat", SUN: "Sun / PH" };
