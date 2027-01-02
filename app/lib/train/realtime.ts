import type { Feature, FeatureCollection, LineString, Position } from "geojson";
import type { DailyTimingRow } from "./timings";
import type { TrainAlert, TrainPattern, TrainRealtime, TrainStopUpdate, TrainTrip, TrainTripUpdate } from "./types";

const ranks: Record<string, number> = {
    NO_SERVICE: 0, REDUCED_SERVICE: 1, SIGNIFICANT_DELAYS: 2, DETOUR: 3, MODIFIED_SERVICE: 4,
};

function findStopUpdate(stops: Record<string, TrainStopUpdate>, code: string, platform: string) {
    if (platform) {
        const direct = stops[`${code}_${platform}`];
        if (direct) return direct;
        for (const part of platform.split("/")) {
            const hit = stops[`${code}_${part.trim()}`];
            if (hit) return hit;
        }
    }
    return stops[code] ?? Object.entries(stops).find(([key]) => key.startsWith(`${code}_`))?.[1];
}

function buildAdjustedStops(base: number, stops: TrainTrip["stops"], update: TrainTripUpdate) {
    const out: TrainTrip["stops"] = [];
    let carry = 0;
    for (let i = 0; i < stops.length; i++) {
        const [code, arr, dep, platform] = stops[i], hit = findStopUpdate(update.stops, code, platform);
        if (hit?.skipped) continue;
        let next = arr + carry, leave = dep + carry;
        if (hit) {
            const shift = hit.arrival ?? hit.departure;
            if (hit.arrivalTime != null) { next = hit.arrivalTime - base; carry = next - arr; }
            else if (shift != null) { next = arr + shift; carry = shift; }
            if (hit.departureTime != null) { leave = hit.departureTime - base; carry = leave - dep; }
            else if (hit.departure != null) { leave = dep + hit.departure; carry = hit.departure; }
            else leave = dep + carry;
        }
        const prev = out.at(-1);
        if (prev) {
            const gap = Math.max(1, arr - stops[i - 1][2]);
            if (next < prev[2] + gap) { const delta = prev[2] + gap - next; next += delta; leave += delta; }
        }
        if (leave < next) leave = next;
        out.push([code, next, leave, platform]);
    }
    return out;
}

export function buildSuspendedStops(alerts: TrainAlert[]) {
    const codes = new Set<string>();
    for (const alert of alerts) {
        if (alert.effect !== "NO_SERVICE") continue;
        for (const stop of alert.stops) codes.add(stop.split("_")[0]);
    }
    return codes;
}

export function buildSuspendedTracks(tracks: Record<string, Position[]>, suspended: Set<string>): FeatureCollection<LineString> {
    const features: Feature<LineString>[] = [];
    if (!suspended.size) return { type: "FeatureCollection", features };
    for (const [key, points] of Object.entries(tracks)) {
        const [from, to] = key.split("-");
        if (points.length < 2 || !suspended.has(from) || !suspended.has(to)) continue;
        features.push({
            type: "Feature",
            geometry: { type: "LineString", coordinates: points.map(([x, y]) => [x, y]) },
            properties: { from, to },
        });
    }
    return { type: "FeatureCollection", features };
}

export function buildTrainAlerts(alerts: TrainAlert[], lines?: string[], codes?: string[]) {
    const allowed = lines ? new Set(lines) : null, nodes = codes ? new Set(codes) : null;
    const merged = new Map<string, TrainAlert>();
    for (const alert of alerts) {
        if (!alert.text) continue;
        if (allowed && !alert.lines.some(line => allowed.has(line))) continue;
        if (nodes && alert.stops.length && !alert.stops.some(stop => nodes.has(stop.split("_")[0]))) continue;
        const prev = merged.get(alert.text);
        if (!prev) { merged.set(alert.text, { ...alert, lines: [...alert.lines], stops: [...alert.stops] }); continue; }
        for (const line of alert.lines) if (!prev.lines.includes(line)) prev.lines.push(line);
        for (const stop of alert.stops) if (!prev.stops.includes(stop)) prev.stops.push(stop);
        if ((ranks[alert.effect] ?? 9) < (ranks[prev.effect] ?? 9)) prev.effect = alert.effect;
    }
    return [...merged.values()].sort((a, b) => (ranks[a.effect] ?? 9) - (ranks[b.effect] ?? 9));
}

export function buildRealtimeTrips<T extends { id?: string; date?: string; start: number; stops: TrainTrip["stops"] }>(
    trips: T[], realtime?: TrainRealtime | null
): T[] {
    if (!realtime || !Object.keys(realtime.updates).length) return trips;
    const out: T[] = [];
    for (const trip of trips) {
        const update = trip.id ? realtime.updates[trip.id] : undefined;
        if (!update || (update.date && trip.date && update.date !== trip.date)) { out.push(trip); continue; }
        if (update.canceled) continue;
        const stops = buildAdjustedStops(trip.start, trip.stops, update);
        if (stops.length > 1) out.push({ ...trip, stops });
    }
    return out;
}

export type RealtimeTimingRow = DailyTimingRow & {
    suspended?: boolean;
    trains: (DailyTimingRow["trains"][number] & { delay?: number })[];
};

export function buildRealtimeStation(
    timings: DailyTimingRow[], trips: TrainPattern[], realtime?: TrainRealtime | null
): {
    timings: RealtimeTimingRow[];
    trips: TrainPattern[];
    runs: { start: number; run: number; name: string; stops: TrainTrip["stops"]; lineCode: string }[];
    suspended: Set<string>;
} {
    const suspended = buildSuspendedStops(realtime?.alerts ?? []);
    const flatten = (list: TrainPattern[], skip?: Set<string>) => list.flatMap(({ runs, stops, lineCode, name }, t) =>
        runs.flatMap(([start, run], r) => skip?.has(`${t}:${r}`) ? [] : [{ start, run, name, stops, lineCode }])
    ).sort((a, b) => a.start - b.start);
    if (!realtime || (!Object.keys(realtime.updates).length && !suspended.size)) {
        return { timings, trips, runs: flatten(trips), suspended };
    }
    const next: TrainPattern[] = trips.map(pattern => ({ ...pattern, runs: [...pattern.runs] }));
    const slots = new Map<string, { trip: number; run: number; stops: TrainTrip["stops"]; canceled?: boolean }>();
    const replaced = new Set<string>();
    for (let t = 0; t < trips.length; t++) {
        const pattern = trips[t];
        for (let r = 0; r < pattern.runs.length; r++) {
            const run = pattern.runs[r], id = run[5], date = run[6];
            const update = id ? realtime.updates[id] : undefined;
            if (!update || (update.date && date && update.date !== date)) continue;
            replaced.add(`${t}:${r}`);
            if (update.canceled) { slots.set(`${t}:${r}`, { trip: t, run: r, stops: [], canceled: true }); continue; }
            const stops = buildAdjustedStops(run[0], pattern.stops, update);
            if (stops.length < 2) { slots.set(`${t}:${r}`, { trip: t, run: r, stops: [], canceled: true }); continue; }
            const index = next.push({ ...pattern, stops, runs: [run] }) - 1;
            slots.set(`${t}:${r}`, { trip: index, run: 0, stops });
        }
    }
    const rows: RealtimeTimingRow[] = timings.map(row => {
        const sample = row.trains[0] ? trips[row.trains[0].trip]?.stops : undefined;
        const pos = sample?.findIndex(stop => stop[0] === row.code) ?? -1;
        const peer = pos >= 0 ? sample?.[row.terminating ? pos - 1 : pos + 1]?.[0] : undefined;
        if (suspended.has(row.code) && peer && suspended.has(peer)) {
            return { ...row, suspended: true, trains: [] };
        }
        const trains: RealtimeTimingRow["trains"] = [];
        for (const train of row.trains) {
            const mapped = slots.get(`${train.trip}:${train.run}`);
            if (!mapped) { trains.push(train); continue; }
            if (mapped.canceled) continue;
            const run = trips[train.trip].runs[train.run], stop = mapped.stops.find(item => item[0] === row.code);
            if (!stop) continue;
            const arrival = (run[0] + stop[1]) * 1000, departure = (run[0] + stop[2]) * 1000;
            const delay = Math.round(((row.terminating ? arrival : departure) - (row.terminating ? train.arrival : train.departure)) / 1000);
            trains.push({ arrival, departure, trip: mapped.trip, run: mapped.run, ...(delay > 0 && { delay }) });
        }
        trains.sort((a, b) => a.departure - b.departure);
        const last = trains.length ? Math.max(row.last, trains.at(-1)!.departure) : row.last;
        return { ...row, last, trains };
    });
    return { timings: rows, trips: next, runs: flatten(next, replaced), suspended };
}
