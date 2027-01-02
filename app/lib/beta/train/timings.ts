import type { Position } from "geojson";
import { compareNumeric } from "../format";
import { columns, formatTime, getDayType, getSgtMidnight } from "../../time";
import { getTrainLine, trainLines } from "./catalog";
import { chainTrainRuns, getActiveServices, getTrainJourney, type collectTrainLegs } from "../../train/runs";
import type { TrainPattern, TrainSchedule, TrainStation, TrainTiming } from "../../train/types";

const terminus: Record<string, string[]> = {
    EWL: ["Pasir Ris", "Tuas Link", "Joo Koon", "Tanah Merah", "Changi Airport"],
    NSL: ["Jurong East", "Marina South Pier"],
    NEL: ["HarbourFront", "Punggol Coast"],
    CCL: ["Clockwise", "Anticlockwise", "Dhoby Ghaut", "Stadium", "Prince Edward Road"],
    DTL: ["Bukit Panjang", "Sungei Bedok"],
    TEL: ["Woodlands North", "Sungei Bedok"],
    BPLRT: ["Choa Chu Kang", "Choa Chu Kang Service A", "Choa Chu Kang Service B"],
    SKLRT: ["Sengkang", "SengKang East Loop (Inner)", "SengKang East Loop (Outer)", "SengKang West Loop (Inner)", "SengKang West Loop (Outer)"],
    PGLRT: ["Punggol", "Punggol East Loop (Inner)", "Punggol East Loop (Outer)", "Punggol West Loop (Inner)", "Punggol West Loop (Outer)"],
};

function buildWeeklyTimings(
    line: string, codes: string[], schedule: TrainSchedule, group: TrainStation[] | undefined,
    merged: Map<string, string>, routes: Map<string, string[]>
) {
    const out: (NonNullable<TrainSchedule["timings"]>[string][number] & { code: string; to?: string; regular: boolean })[] = [];
    const minutes = (time: string) => (Number(time.slice(0, 2)) * 60 + Number(time.slice(2)) + 1260) % 1440;
    for (const code of codes) {
        const items = (schedule.timings?.[code] ?? []).filter(row =>
            !row.terminating && (!routes.size || routes.has(`${code}\0${row.destination}\0${row.via ?? ""}`))
        ).map(row => ({
            ...row, platform: merged.get(`${code}\0${row.platform}`) ?? row.platform,
            route: routes.get(`${code}\0${row.destination}\0${row.via ?? ""}`) ?? [],
        }));
        for (const { destination, via, route, ...row } of items) {
            const filtered: typeof row = { platform: row.platform };
            for (const type of columns) {
                const pair = row[type];
                if (pair && !items.some(other =>
                    other[type] && route.length > 0 && route.length < other.route.length
                    && route.every((stop, k) => other.route[k] === stop) && minutes(other[type][1]) >= minutes(pair[1])
                )) filtered[type] = pair;
            }
            if (!columns.some(type => filtered[type])) continue;
            out.push({
                ...filtered, code, via,
                to: via ?? group?.find(s => s.english === destination.split(" Service ")[0])?.code.split(" ")
                    .find(id => id.startsWith(code.slice(0, 2))),
                destination: via ? destination.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : destination,
                regular: terminus[line]?.some(name => name.toLowerCase() === destination.toLowerCase()) ?? false,
            });
        }
    }
    return out;
}

export function buildTrainTimings(codes: string[], schedules: { line: string; schedule: TrainSchedule }[], now: number) {
    const midnight = getSgtMidnight(now / 1000);
    const weekly: ReturnType<typeof buildWeeklyTimings> = [];
    const timings = new Map<string, TrainTiming & { to?: string; via?: string; regular: boolean }>();
    const patterns = new Map<string, number>(), trips: TrainPattern[] = [];
    const locations = new Map<string, { coordinates: Position; lineCode: string }>();
    const platforms = new Map<string, { coordinates: Position; letters: Map<string, Set<string>> }>();

    for (const { line, schedule } of schedules) {
        const prefix = trainLines[line].prefixes[0], group = getTrainLine(line)?.stations, routes = new Map<string, string[]>();
        const linked = schedule.runs.some(run => run[4] !== undefined);
        const { links, arrivals, platforms: merged } = chainTrainRuns(schedule.runs, schedule.patterns);
        for (let r = 0; r < schedule.runs.length; r++) {
            const [, list] = schedule.patterns[schedule.runs[r][2]];
            for (let i = 0; i < list.length - 1; i++) {
                const code = list[i][0];
                if (!codes.includes(code)) continue;
                const { destination: dest, route, via } = getTrainJourney(line, r, i, schedule.runs, schedule.patterns, group, linked);
                const key = `${code}\0${dest}\0${via ?? ""}`;
                if ((routes.get(key)?.length ?? 0) < route.length) routes.set(key, route);
            }
        }
        weekly.push(...buildWeeklyTimings(line, codes, schedule, group, merged, routes));
        for (const [code, coordinates] of Object.entries(schedule.locations)) locations.set(code, { coordinates, lineCode: prefix });
        for (const [, offsets] of schedule.patterns) {
            for (const [code, , , platform] of offsets) {
                if (!platform || !codes.includes(code)) continue;
                const coordinates = schedule.locations[code];
                if (!coordinates) continue;
                const key = coordinates.join();
                const { letters } = platforms.get(key) ?? platforms.set(key, { coordinates, letters: new Map() }).get(key)!;
                const set = letters.get(prefix) ?? letters.set(prefix, new Set()).get(prefix)!;
                for (const letter of platform.split("/")) set.add(letter.trim());
            }
        }
        const daily = new Map<string, { row: TrainTiming & { to?: string; via?: string; regular: boolean }; route: string[] }[]>();
        const lrt = line.endsWith("LRT"), prev: (number | undefined)[] = [];
        for (let r = 0; r < links.length; r++) if (links[r] !== undefined) prev[links[r]!] = r;
        for (const start of [midnight - 86400, midnight, midnight + 86400]) {
            const active = getActiveServices(schedule.calendar, start), slots = new Map<number, { trip: number; run: number }>();
            const connected = new Set<number>(), roster = new Map<string, number[]>();
            if (!lrt) {
                for (let r = 0; r < schedule.runs.length; r++) {
                    const [id, service] = schedule.runs[r], key = id.split("_").at(-2);
                    if (active.has(service) && key) (roster.get(key) ?? roster.set(key, []).get(key)!).push(r);
                }
                for (const list of roster.values()) list.sort((a, b) => schedule.runs[a][3] - schedule.runs[b][3]);
            }
            const assign = (r: number) => {
                const hit = slots.get(r);
                if (hit) return hit;
                const [id, , index, base] = schedule.runs[r], [, list] = schedule.patterns[index];
                const { destination: dest, label } = getTrainJourney(line, r, 0, schedule.runs, schedule.patterns, group, linked);
                const key = `${line}:${index}:${dest}`;
                const trip = patterns.get(key) ?? patterns.set(key, trips.push({
                    lineCode: prefix, name: label, runs: [],
                    stops: list.map(([code, a, d, raw = ""]): [string, number, number, string] => [
                        code, a, d, merged.get(`${code}\0${raw}`) ?? raw,
                    ]),
                }) - 1).get(key)!;
                const number = Number(id.split("_").at(lrt ? -1 : -2));
                const slot = {
                    trip, run: trips[trip].runs.push(
                        arrivals.has(r) ? [start + base, number, start + arrivals.get(r)!] : [start + base, number]
                    ) - 1,
                };
                slots.set(r, slot);
                return slot;
            };
            const connect = (r: number) => {
                if (connected.has(r)) return;
                const chain = !lrt ? roster.get(schedule.runs[r][0].split("_").at(-2) ?? "") : undefined;
                if (chain?.length) {
                    for (let k = 0; k < chain.length; k++) {
                        connected.add(chain[k]);
                        if (k === 0) continue;
                        const a = assign(chain[k - 1]), b = assign(chain[k]);
                        trips[a.trip].runs[a.run][4] = [b.trip, b.run];
                        trips[b.trip].runs[b.run][3] = [a.trip, a.run];
                    }
                    return;
                }
                const seen = new Set<number>();
                let head = r;
                while (prev[head] !== undefined && !seen.has(prev[head]!) && !connected.has(prev[head]!)) {
                    seen.add(head);
                    head = prev[head]!;
                }
                for (let cur: number | undefined = head; cur !== undefined && !connected.has(cur); cur = links[cur]) {
                    connected.add(cur);
                    if (links[cur] === undefined) break;
                    const a = assign(cur), b = assign(links[cur]!);
                    trips[a.trip].runs[a.run][4] = [b.trip, b.run];
                    trips[b.trip].runs[b.run][3] = [a.trip, a.run];
                }
            };
            for (let r = 0; r < schedule.runs.length; r++) {
                const [, service, index, base] = schedule.runs[r];
                if (!active.has(service)) continue;
                const [, list] = schedule.patterns[index];
                for (let i = 0; i < (links[r] !== undefined ? list.length - 1 : list.length); i++) {
                    const [code, arrival, departure, raw = ""] = list[i], platform = merged.get(`${code}\0${raw}`) ?? raw;
                    if (!codes.includes(code)) continue;
                    const terminating = i === list.length - 1;
                    const { destination: dest, route, via } = getTrainJourney(line, r, i, schedule.runs, schedule.patterns, group, linked);
                    const key = JSON.stringify(terminating ? [start, code, platform] : [start, code, platform, dest, via]);
                    const value = (start + base + (terminating ? arrival : departure)) * 1000;
                    let row = timings.get(key);
                    if (!row) {
                        row = {
                            code, day: start * 1000, platform, via, ...(terminating && { terminating }), first: value, last: value, trains: [],
                            to: via ?? group?.find(s => s.english === dest.split(" Service ")[0])?.code.split(" ")
                                .find(id => id.startsWith(code.slice(0, 2))),
                            destination: via ? dest.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : dest,
                            regular: terminus[line]?.some(name => name.toLowerCase() === dest.toLowerCase()) ?? false,
                        };
                        timings.set(key, row);
                        if (!terminating) {
                            const bucket = `${start}\0${code}`;
                            (daily.get(bucket) ?? daily.set(bucket, []).get(bucket)!).push({
                                row, route: routes.get(`${code}\0${dest}\0${via ?? ""}`) ?? route,
                            });
                        }
                    }
                    row.first = Math.min(row.first, value);
                    row.last = Math.max(row.last, value);
                    if (value + 6000 > now) {
                        row.trains.push({
                            arrival: (start + (i === 0 && arrivals.has(r) ? arrivals.get(r)! : base + arrival)) * 1000,
                            departure: value, ...assign(r),
                        });
                        connect(r);
                    }
                }
                if (start + base + list.at(-1)![1] >= now / 1000) assign(r);
            }
        }
        for (const items of daily.values()) {
            for (const { row, route } of items) {
                if (items.some(other =>
                    route.length > 0 && route.length < other.route.length
                    && route.every((stop, k) => other.route[k] === stop) && other.row.last >= row.last
                )) row.hidden = true;
            }
        }
    }
    for (const row of timings.values()) row.trains.sort((a, b) => a.departure - b.departure);
    return {
        weekly, timings: [...timings.values()], trips, locations,
        platformGroups: [...platforms.values()].map(({ coordinates, letters }) => ({
            coordinates,
            labels: [...letters].flatMap(([prefix, values]) => [...values].map(label => ({ lineCode: prefix, label })))
                .sort((a, b) => a.label.localeCompare(b.label)),
        })),
    };
}

export type WeeklyTimingRow = NonNullable<TrainSchedule["timings"]>[string][number] & { code: string; to?: string; regular: boolean };
export type DailyTimingRow = TrainTiming & { to?: string; via?: string; regular: boolean };

export function buildStationSchedules(station: { codes: string[]; timings: DailyTimingRow[] }, time: number) {
    const midnight = getSgtMidnight(time / 1000) * 1000;
    return station.codes.map(code => {
        const timings = station.timings.filter(row => row.code === code);
        const day = timings.find(row => row.day < midnight && row.last + 6000 > time)?.day ?? midnight;
        return { code, day, entries: timings.filter(row => row.day === day).map(row => ({
            week: undefined as WeeklyTimingRow | undefined, ...row,
            times: row.trains.filter(train => train.departure + 6000 > time && train.arrival <= time + 5_999_000),
        })) };
    });
}

export function buildStationRows(
    code: string, day: number, daily: (DailyTimingRow & { week?: WeeklyTimingRow; times: TrainTiming["trains"] })[],
    all: WeeklyTimingRow[], weekly: boolean, time: number
) {
    const entries = weekly ? daily.filter(row => !row.terminating && !row.hidden).map(row => ({ ...row })) : daily.flatMap(row => {
        if (!row.times.length) return [];
        if (!row.platform.includes("/")) return [{ ...row, times: row.times.slice(0, 3) }];
        const lanes: typeof row.times[] = [];
        for (const train of row.times) {
            const lane = lanes.find(slot => slot.at(-1)!.departure <= train.arrival);
            if (lane) lane.push(train); else lanes.push([train]);
        }
        return lanes.filter(lane => row.times.indexOf(lane[0]) < 3).map(lane => ({ ...row, times: lane.slice(0, 3) }));
    });
    const current = getDayType(day);
    if (weekly) {
        for (const row of all.filter(item => item.code === code)) {
            const match = entries.find(item =>
                item.platform === row.platform && item.destination === row.destination
                && item.via === row.via && Boolean(item.terminating) === Boolean(row.terminating)
            );
            if (match) match.week = row;
            else entries.push({ ...row, day, first: 0, last: 0, trains: [], times: [], week: row });
        }
        const ending = (row: typeof entries[number]) => {
            if (row.last) return (Math.floor((row.last - day) / 60_000) + 1260) % 1440;
            const value = row.week?.[current]?.[1] ?? columns.map(key => row.week?.[key]?.[1]).find(Boolean);
            return value ? (Number(value.slice(0, 2)) * 60 + Number(value.slice(2)) + 1260) % 1440 : Infinity;
        };
        entries.sort((a, b) => compareNumeric(a.platform, b.platform) || ending(a) - ending(b) || a.destination.localeCompare(b.destination));
    } else {
        entries.sort((a, b) =>
            compareNumeric(a.platform, b.platform) || Math.max(time, a.times[0].arrival) - Math.max(time, b.times[0].arrival)
            || a.times[0].departure - b.times[0].departure
        );
    }
    const comparable = weekly && entries.some(row => row.week?.[current]);
    const departures = weekly ? entries.map(({ first, last, regular, week }) =>
        [first, last].map((value, i) => {
            if (!i && !regular) return;
            const original = week?.[current]?.[i].replace(/^(..)(..)$/, "$1:$2"), actual = value ? formatTime(value) : undefined;
            if (!comparable || original === actual) return { actual };
            const minutes = original ? Number(original.slice(0, 2)) * 60 + Number(original.slice(3)) : 0;
            const delta = (Math.floor((value - day) / 60_000) - minutes + 2160) % 1440 - 720;
            return { actual, original, color: actual && (!original || (i ? delta > 0 : delta < 0)) ? "success.main" : "error.main" };
        })
    ) : [];
    const rows: number[] = [];
    for (let i = entries.length - 1; i >= 0; i--) rows[i] = entries[i].platform === entries[i + 1]?.platform ? rows[i + 1] + 1 : 1;
    return { entries, current, departures, rows, date: new Date(day + 28_800_000) };
}

export function getTrainStatus(arrival: number, departure: number, time: number, terminating = false) {
    const passed = (terminating ? arrival : departure) + 6000 <= time;
    const depart = !terminating && (departure <= time || arrival + 6000 <= time);
    const target = depart ? departure : arrival;
    return { passed, depart, target, seconds: Math.ceil((target - time) / 1000) };
}

export function getTrainFocus(legs: NonNullable<ReturnType<typeof collectTrainLegs>>["legs"], time: number) {
    for (const leg of legs) {
        const index = leg.stops.findIndex(({ arrival, departure }, index) => !getTrainStatus(
            arrival, departure, time, leg.stops.length === leg.pattern.stops.length && index === leg.stops.length - 1
        ).passed);
        if (index >= 0) return { key: leg.key, index };
    }
}
