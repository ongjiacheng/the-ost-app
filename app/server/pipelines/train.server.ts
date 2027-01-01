import csv from "csv-parser";
import { unzipSync } from "fflate";
import type { Position } from "geojson";
import { Readable } from "node:stream";
import { getTrainLine, trainLines } from "../../lib/train/catalog";
import { chainTrainRuns, getTrainJourney } from "../../lib/train/runs";
import { fetchDatamall } from "../datamall.server";
import { saveJson, type Bucket } from "../storage.server";
import type { TrainSchedule, TrainTrip } from "../../lib/train/types";

export async function buildTrainSchedules(bucket: Bucket, emit?: (message: string) => void, download?: (url: string) => void) {
    emit?.("Downloading (0/2)...");
    const response = await fetchDatamall(process.env.DATAMALL_SCHEDULE_TRAIN_URL!);
    if (!response.ok) throw new Error("Failed to download GTFS schedule link.");
    const { value } = await response.json();
    emit?.("Downloading (1/2)...");
    const zip = await fetch(value[0].link);
    if (!zip.ok) throw new Error("Failed to download GTFS schedule.");
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    emit?.("Downloading (2/2)...");
    download?.(value[0].link);
    const seconds = (time: string) => time.split(":").reduce((sum, val) => sum * 60 + Number(val), 0);
    const parse = (file: string) => Readable.from((function* () {
        const data = files[file + ".txt"];
        for (let i = 0; i < data.length; i += 65536) yield Buffer.from(data.subarray(i, i + 65536));
    })()).pipe(csv());
    const calendar: TrainSchedule["calendar"] = {};
    for await (const row of parse("calendar")) {
        calendar[row.service_id] = {
            start: row.start_date, end: row.end_date, exceptions: {},
            days: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map(day => row[day] === "1"),
        };
    }
    for await (const row of parse("calendar_dates")) {
        (calendar[row.service_id] ??= { start: "", end: "", days: [], exceptions: {} }).exceptions[row.date] = row.exception_type === "1";
    }
    const schedules: Record<string, TrainSchedule> = {};
    const stops = new Map<string, { code: string; platform: string; point: Position }>();
    const exits = new Map<string, { code: string; coordinates: Position }[]>();
    for await (const row of parse("stops")) {
        if (row.location_type === "2") {
            const station = row.parent_station || row.stop_code;
            (exits.get(station) ?? exits.set(station, []).get(station)!).push({ code: row.stop_name, coordinates: [+row.stop_lon, +row.stop_lat] });
            continue;
        }
        stops.set(row.stop_id, { code: row.stop_code, platform: row.platform_code, point: [+row.stop_lon, +row.stop_lat] });
    }
    const trips = new Map<string, TrainTrip & { line: string }>(), indexes: Record<string, Map<string, number>> = {};
    for await (const row of parse("trips")) {
        const line = row.trip_id.split("_")[0];
        if (!Object.hasOwn(trainLines, line)) continue;
        schedules[line] ??= { calendar, patterns: [], runs: [], locations: {}, exits: {} };
        indexes[line] ??= new Map();
        trips.set(row.trip_id, { line, id: row.trip_id, service: row.service_id, destination: row.trip_headsign, stops: [] });
    }
    for await (const row of parse("stop_times")) {
        const entry = trips.get(row.trip_id), stop = stops.get(row.stop_id);
        if (!entry || !stop) continue;
        const schedule = schedules[entry.line];
        schedule.locations[stop.code] = stop.point;
        if (exits.has(stop.code)) schedule.exits![stop.code] = exits.get(stop.code)!;
        entry.stops[+row.stop_sequence] = [stop.code, seconds(row.arrival_time), seconds(row.departure_time), stop.platform];
    }
    for (const { line, id, service, destination, stops: list } of trips.values()) {
        const offsets = list.filter(Boolean);
        if (offsets.length < 2) continue;
        const start = offsets[0][1];
        for (const stop of offsets) { stop[1] -= start; stop[2] -= start; }
        const key = JSON.stringify([destination, offsets]), { patterns, runs } = schedules[line];
        if (!indexes[line].has(key)) indexes[line].set(key, patterns.push([destination, offsets]) - 1);
        runs.push([id, service, indexes[line].get(key)!, start]);
    }
    for (const line of Object.keys(trainLines)) if (!schedules[line]?.runs.length) throw new Error(`Missing ${line} schedule.`);
    const uploads = [];
    for (const [line, schedule] of Object.entries(schedules)) {
        const services = [...new Set(schedule.runs.map(run => run[1]))];
        const end = services.map(id => calendar[id]?.end ?? "").sort().at(-1) ?? "";
        const active = { WD: new Set<string>(), SAT: new Set<string>(), SUN: new Set<string>() };
        for (
            const date = new Date(Date.now() + 28_800_000); !active.WD.size || !active.SAT.size || !active.SUN.size;
            date.setUTCDate(date.getUTCDate() + 1)
        ) {
            const day = date.toISOString().slice(0, 10).replaceAll("-", "");
            if (day > end) break;
            const weekday = date.getUTCDay(), ids = weekday === 0 ? active.SUN : weekday === 6 ? active.SAT : active.WD;
            if (ids.size) continue;
            for (const id of services) {
                const entry = calendar[id];
                if (entry?.days[weekday] && entry.start !== entry.end && entry.start <= day && day <= entry.end) ids.add(id);
            }
        }
        const { links, platforms } = chainTrainRuns(schedule.runs, schedule.patterns);
        for (let i = 0; i < schedule.runs.length; i++) if (links[i] !== undefined) schedule.runs[i].push(links[i]!);
        const linked = links.some(val => val !== undefined), group = getTrainLine(line), types = ["WD", "SAT", "SUN"] as const;
        const rows = new Map<string, {
            code: string; route: string[]; timing: NonNullable<TrainSchedule["timings"]>[string][number];
            ranges: Partial<Record<typeof types[number], [number, number]>>;
        }>();
        for (let r = 0; r < schedule.runs.length; r++) {
            const [, service, index, base] = schedule.runs[r], days = types.filter(type => active[type].has(service));
            if (!days.length) continue;
            const [, list] = schedule.patterns[index];
            for (let i = 0; i < list.length - 1; i++) {
                const [code, , departure, raw = ""] = list[i], platform = platforms.get(`${code}\0${raw}`) ?? raw;
                const { destination: dest, route, via } = getTrainJourney(line, r, i, schedule.runs, schedule.patterns, group?.stations, linked);
                const key = JSON.stringify([code, platform, dest, via]);
                const entry = rows.get(key) ?? rows.set(key, {
                    code, route, timing: { platform, destination: dest, via }, ranges: {},
                }).get(key)!;
                if (route.length > entry.route.length) entry.route = route;
                const val = base + departure;
                for (const type of days) {
                    const range = entry.ranges[type] ??= [val, val];
                    range[0] = Math.min(range[0], val);
                    range[1] = Math.max(range[1], val);
                }
            }
        }
        const grouped = new Map<string, typeof rows extends Map<string, infer V> ? V[] : never>();
        for (const entry of rows.values()) (grouped.get(entry.code) ?? grouped.set(entry.code, []).get(entry.code)!).push(entry);
        schedule.timings = {};
        for (const [code, entries] of grouped) {
            for (const { ranges, route, timing } of entries) {
                for (const type of types) {
                    const range = ranges[type];
                    if (range && !entries.some(other =>
                        other.ranges[type] && route.length > 0 && route.length < other.route.length
                        && route.every((stop, k) => other.route[k] === stop) && other.ranges[type]![1] >= range[1]
                    )) timing[type] = range.map(val => new Date(val * 1000).toISOString().slice(11, 16).replace(":", "")) as [string, string];
                }
                if (types.some(type => timing[type])) (schedule.timings[code] ??= []).push(timing);
            }
        }
        uploads.push([line, schedule] as const);
    }
    let saved = 0;
    emit?.(`Uploading (0/${uploads.length})...`);
    await Promise.all(uploads.map(async ([line, schedule]) => {
        await saveJson(bucket, `train/${line}.json`, schedule, { resumable: false });
        emit?.(`Uploading (${++saved}/${uploads.length})...`);
    }));
}
