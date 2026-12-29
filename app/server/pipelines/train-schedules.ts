import { Readable } from "node:stream";
import csv from "csv-parser";
import { unzipSync } from "fflate";

import { lines } from "../../constants";
import { chainTrainRuns, getChainDestination, getTrainVia } from "../../lib/rail";
import { getLineGroup } from "../../lib/stations";
import { fetchDatamall } from "../datamall";
import { saveJson, type Bucket } from "../storage";

import type { Position } from "geojson";
import type { TrainScheduleType, TrainTripType } from "../../types";

export async function buildTrainSchedules(bucket: Bucket, emit?: (message: string) => void) {
    emit?.("Downloading (0/2)...");
    const response = await fetchDatamall(process.env.DATAMALL_SCHEDULE_TRAIN_URL!);
    if (!response.ok) throw new Error("Failed to download GTFS schedule link.");
    const { value } = await response.json();
    emit?.("Downloading (1/2)...");
    const zip = await fetch(value[0].link);
    if (!zip.ok) throw new Error("Failed to download GTFS schedule.");
    const files = unzipSync(new Uint8Array(await zip.arrayBuffer()));
    emit?.("Downloading (2/2)...");
    const buildSeconds = (time: string) => time.split(":").reduce((sum, val) => sum * 60 + Number(val), 0);
    function buildRows(file: string) {
        const data = files[file + ".txt"];
        return Readable.from((function* () {
            for (let i = 0; i < data.length; i += 65536) yield Buffer.from(data.subarray(i, i + 65536));
        })()).pipe(csv());
    }
    const calendar: TrainScheduleType["calendar"] = {};
    for await (const row of buildRows("calendar")) {
        calendar[row.service_id] = {
            start: row.start_date, end: row.end_date, exceptions: {},
            days: ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"].map(day => row[day] === "1"),
        };
    }
    for await (const row of buildRows("calendar_dates")) {
        const service = calendar[row.service_id] ??= { start: "", end: "", days: [], exceptions: {} };
        service.exceptions[row.date] = row.exception_type === "1";
    }
    const schedules: Record<string, TrainScheduleType> = {};
    const stops = new Map<string, { code: string; platform: string; point: Position }>();
    const exits = new Map<string, { code: string; coordinates: Position }[]>();
    for await (const row of buildRows("stops")) {
        if (row.location_type === "2") {
            const station = row.parent_station || row.stop_code;
            const list = exits.get(station) ?? [];
            list.push({ code: row.stop_name, coordinates: [+row.stop_lon, +row.stop_lat] });
            exits.set(station, list);
            continue;
        }
        stops.set(row.stop_id, { code: row.stop_code, platform: row.platform_code, point: [+row.stop_lon, +row.stop_lat] });
    }
    const trips = new Map<string, TrainTripType & { line: string; block?: string }>();
    const indexes: Record<string, Map<string, number>> = {};
    const blocks: Record<string, (string | undefined)[]> = {};
    for await (const row of buildRows("trips")) {
        const line = row.trip_id.split("_")[0];
        if (!Object.hasOwn(lines, line)) continue;
        schedules[line] ??= { calendar, patterns: [], runs: [], locations: {}, exits: {} };
        indexes[line] ??= new Map();
        blocks[line] ??= [];
        trips.set(row.trip_id, {
            line, id: row.trip_id, service: row.service_id, destination: row.trip_headsign,
            block: row.block_id?.trim() || undefined, stops: [],
        });
    }
    for await (const row of buildRows("stop_times")) {
        const entry = trips.get(row.trip_id);
        const stop = stops.get(row.stop_id);
        if (!entry || !stop) continue;
        const schedule = schedules[entry.line];
        schedule.locations[stop.code] = stop.point;
        if (exits.has(stop.code)) schedule.exits![stop.code] = exits.get(stop.code)!;
        entry.stops[+row.stop_sequence] = [stop.code, buildSeconds(row.arrival_time), buildSeconds(row.departure_time), stop.platform];
    }
    for (const { line, id, service, destination, block, stops: tripStops } of trips.values()) {
        const offsets = tripStops.filter(Boolean);
        if (offsets.length < 2) continue;
        const start = offsets[0][1];
        for (const stop of offsets) {
            stop[1] -= start;
            stop[2] -= start;
        }
        const key = JSON.stringify([destination, offsets]);
        const { patterns, runs } = schedules[line];
        if (!indexes[line].has(key)) indexes[line].set(key, patterns.push([destination, offsets]) - 1);
        runs.push([id, service, indexes[line].get(key)!, start]);
        blocks[line].push(block);
    }
    for (const line of Object.keys(lines))
        if (!schedules[line]?.runs.length) throw new Error(`Missing ${line} schedule.`);
    const uploads = [];
    for (const [line, schedule] of Object.entries(schedules)) {
        const services = [...new Set(schedule.runs.map(run => run[1]))];
        const end = services.map(id => calendar[id]?.end ?? "").sort().at(-1) ?? "";
        const active = { WD: new Set<string>(), SAT: new Set<string>(), SUN: new Set<string>() };
        for (
            const date = new Date(Date.now() + 28_800_000);
            !active.WD.size || !active.SAT.size || !active.SUN.size;
            date.setUTCDate(date.getUTCDate() + 1)
        ) {
            const day = date.toISOString().slice(0, 10).replaceAll("-", "");
            if (day > end) break;
            const weekday = date.getUTCDay();
            const ids = weekday === 0 ? active.SUN : weekday === 6 ? active.SAT : active.WD;
            if (ids.size) continue;
            for (const id of services) {
                const entry = calendar[id];
                if (entry?.days[weekday] && entry.start !== entry.end && entry.start <= day && day <= entry.end) ids.add(id);
            }
        }
        const links = chainTrainRuns(schedule.runs, schedule.patterns, blocks[line] ?? []);
        for (let i = 0; i < schedule.runs.length; i++) {
            if (links[i] !== undefined) schedule.runs[i].push(links[i]!);
        }
        const linked = links.some(v => v !== undefined);
        const group = getLineGroup(line);
        const types = ["WD", "SAT", "SUN"] as const;
        const rows = new Map<string, {
            code: string;
            timing: NonNullable<TrainScheduleType["timings"]>[string][number];
            ranges: Partial<Record<typeof types[number], [number, number]>>;
        }>();
        for (let r = 0; r < schedule.runs.length; r++) {
            const [, service, index, base, next] = schedule.runs[r];
            const days = types.filter(type => active[type].has(service));
            if (!days.length) continue;
            const [, stops] = schedule.patterns[index];
            for (let i = 0; i < (linked && next === undefined ? stops.length : stops.length - 1); i++) {
                const [code, arrival, departure, platform = ""] = stops[i];
                const terminating = i === stops.length - 1;
                const dest = getChainDestination(line, r, code, schedule.runs, schedule.patterns, group?.stations, linked);
                const via = terminating ? undefined : getTrainVia(line, code, stops[i + 1][0], dest);
                const key = JSON.stringify([code, platform, dest, via, terminating || undefined]);
                if (!rows.has(key)) rows.set(key, {
                    code, timing: { platform, destination: dest, via, ...(terminating && { terminating }) }, ranges: {},
                });
                const { ranges } = rows.get(key)!;
                const val = base + (terminating ? arrival : departure);
                for (const type of days) {
                    const range = ranges[type] ??= [val, val];
                    range[0] = Math.min(range[0], val);
                    range[1] = Math.max(range[1], val);
                }
            }
        }
        schedule.timings = {};
        for (const { code, ranges, timing } of rows.values()) {
            for (const type of types) {
                const range = ranges[type];
                if (range) timing[type] = range.map(val => new Date(val * 1000).toISOString().slice(11, 16).replace(":", "")) as [string, string];
            }
            (schedule.timings[code] ??= []).push(timing);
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
