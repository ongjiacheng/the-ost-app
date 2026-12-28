import { holidays } from "../constants";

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
