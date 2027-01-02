import stations from "../assets/stations.json";
import { slugifyStation, compareNumeric } from "./format";
import { nodeHref } from "./transport";
import type { Position, Feature, FeatureCollection, LineString } from "geojson";
import holidays from "../assets/holidays.json";
import { getSgtMidnight, columns, formatTime, getDayType } from "./time";
import { getSearchDistance, type Coordinates, type SearchEntry, buildSearchMatch } from "./search";
import type { Video } from "./video";
import { GTFS_TTL, getCache, loadCache } from "./cache";
import type { ClientLoaderFunctionArgs } from "react-router";
import type { loadTrain } from "../server/services.server";

type TrainData = Awaited<ReturnType<typeof loadTrain>>;

export type StationIndex = {
    exits: { code: string; coordinates: Position }[];
    codes: string[];
    name: string;
    coordinates?: Position;
    lines: string[];
    stops: { code: string; name: string; coordinates: Position; exits: string[]; services: string[] }[];
    stations: { code: string; name: string; services: string[] }[];
};

export type TrainStation = { english: string; chinese: string; malay?: string; tamil: string; code: string; };

export type TrainCrowd = { Station: string; StartTime: string; EndTime: string; CrowdLevel: "l" | "m" | "h" | "NA"; };

export type TrainTrip = {
    id: string; destination: string; service: string;
    stops: [code: string, arrival: number, departure: number, platform: string][];
};

export type TrainRun = [
    start: number, run: number, arrived?: number | null,
    prev?: [trip: number, run: number] | null, next?: [trip: number, run: number] | null,
    id?: string, date?: string,
];

export type TrainAlert = {
    id: string;
    lines: string[];
    stops: string[];
    effect: string;
    cause?: string;
    text: string;
    start?: number;
    end?: number;
};

export type TrainStopUpdate = {
    arrival?: number;
    departure?: number;
    arrivalTime?: number;
    departureTime?: number;
    skipped?: boolean;
};

export type TrainTripUpdate = {
    date?: string;
    canceled?: boolean;
    stops: Record<string, TrainStopUpdate>;
};

export type TrainRealtime = {
    timestamp: number;
    alerts: TrainAlert[];
    updates: Record<string, TrainTripUpdate>;
};

export type TrainPattern = {
    lineCode: string; name: string; stops: TrainTrip["stops"]; runs: TrainRun[];
};

export type TrainTiming = {
    code: string;
    day: number;
    platform: string;
    destination: string;
    terminating?: boolean;
    hidden?: boolean;
    first: number;
    last: number;
    trains: { arrival: number; departure: number; trip: number; run: number; delay?: number }[];
};

export type TrainSchedule = {
    timings?: Record<string, {
        platform: string; destination: string; via?: string; terminating?: boolean;
        WD?: [string, string]; SAT?: [string, string]; SUN?: [string, string];
    }[]>;
    calendar: Record<string, { start: string; end: string; days: boolean[]; exceptions: Record<string, boolean> }>;
    locations: Record<string, Position>;
    exits?: Record<string, { code: string; coordinates: Position }[]>;
    patterns: [destination: string, offsets: TrainTrip["stops"]][];
    runs: [id: string, service: string, pattern: number, start: number, next?: number][];
};

export type WeeklyTimingRow = NonNullable<TrainSchedule["timings"]>[string][number] & { code: string; to?: string; regular: boolean };
export type DailyTimingRow = TrainTiming & { to?: string; via?: string; regular: boolean; suspended?: boolean };

export type RealtimeTimingRow = DailyTimingRow & {
    suspended?: boolean;
    trains: (DailyTimingRow["trains"][number] & { delay?: number })[];
};

export async function loadTrainCache({ params, serverLoader }: ClientLoaderFunctionArgs): Promise<TrainData> {
    const line = params.train?.toUpperCase(), all = line ? getCache<TrainData>("train:ALL") : undefined;
    if (line && all?.lines[line]) {
        return {
            network: all.lines[line], line, tracks: all.tracks, lines: all.lines,
            trips: all.trips.filter(trip => trip.lineCode === trainLines[line].prefixes[0]),
        };
    }
    return loadCache(`train:${line ?? "ALL"}`, () => serverLoader() as Promise<TrainData>, GTFS_TTL);
}

export const trainLines: Record<string, { prefixes: string[]; crowd: string[] }> = {
    EWL: { prefixes: ["EW", "CG"], crowd: ["EWL", "CGL"] },
    NSL: { prefixes: ["NS"], crowd: ["NSL"] },
    NEL: { prefixes: ["NE"], crowd: ["NEL"] },
    CCL: { prefixes: ["CC"], crowd: ["CCL", "CEL"] },
    DTL: { prefixes: ["DT"], crowd: ["DTL"] },
    TEL: { prefixes: ["TE"], crowd: ["TEL"] },
    BPLRT: { prefixes: ["BP"], crowd: ["BPL"] },
    SKLRT: { prefixes: ["ST", "SE", "SW"], crowd: ["SLRT"] },
    PGLRT: { prefixes: ["PT", "PE", "PW"], crowd: ["PLRT"] },
};

export const trainThemeMap: Record<string, string> = {
    JR: "#0099AA", JS: "#0099AA", JE: "#0099AA", JW: "#0099AA",
    CR: "#70A200", CP: "#70A200", EW: "#009645", CG: "#009645",
    NS: "#E23716", NE: "#8600A3", CC: "#FA9F0D", DT: "#0070D6",
    TE: "#C46F26", BP: "#5F6C5D", ST: "#5F6C5D", SE: "#5F6C5D",
    SW: "#5F6C5D", PT: "#5F6C5D", PE: "#5F6C5D", PW: "#5F6C5D",
};

export const lightTrainLines = new Set(["CC", "CR", "CP"]);
export const separateStations = new Set(["BP6", "DT1", "EW2", "DT32", "NS21", "DT11"]);

export const trainLoadMap = {
    l: { label: "Low", color: "#288447" }, m: { label: "Medium", color: "#d78100" },
    h: { label: "High", color: "#cf3535" }, NA: { label: "Unavailable", color: "#81878d" },
};

export const trainStations = stations.flatMap(group => group.stations).reduce((map, station) => {
    const slug = slugifyStation(station.english);
    return map.set(slug, [...(map.get(slug) ?? []), station]);
}, new Map<string, TrainStation[]>());

export const trainGraph = new Map(stations.flatMap(group => group.stations.flatMap(({ english, code }) =>
    code.split(" ").map(id => [id, { name: english, previous: [] as string[], next: [] as string[] }] as const)
)));
for (const prefix of new Set([...trainGraph.keys()].map(code => code.slice(0, 2)))) {
    const path = [...trainGraph.keys()].filter(code => code.startsWith(prefix));
    if (["SE", "SW", "PE", "PW"].includes(prefix)) { path.unshift(prefix[0] + "TC"); path.push(prefix[0] + "TC"); }
    for (let i = 1; i < path.length; i++) {
        trainGraph.get(path[i - 1])!.next.push(path[i]);
        trainGraph.get(path[i])!.previous.push(path[i - 1]);
    }
}
for (const [from, to, side] of [["CC34", "CC4", "previous"], ["BP13", "BP6", "next"]] as const) {
    trainGraph.get(from)!.next.push(to);
    trainGraph.get(to)![side].push(from);
}

export function getTrainLine(line: string) {
    const prefix = trainLines[line]?.prefixes[0];
    return prefix ? stations.find(group => group.stations.some(station => station.code.startsWith(prefix))) : undefined;
}

export function buildStationCodes(rows: TrainStation[]) {
    return [...new Set(rows.flatMap(row => row.code.split(" ")))];
}

const identities = new Map([...trainStations].flatMap(([slug, rows]) => {
    const ids = buildStationCodes(rows);
    const info = { id: ids[0], codes: ids.join(" "), name: rows[0].english, rows };
    return [slug, ...ids].map(key => [key, info] as const);
}));

export function resolveStation(key: string) {
    return identities.get(key) ?? key.split(/[-/]/).map(code => identities.get(code)).find(Boolean);
}

export function getTrainStation(key: string) {
    return identities.get(key)?.rows;
}



export function getActiveServices(calendar: TrainSchedule["calendar"], midnight: number): Set<string> {
    const date = new Date((midnight + 28_800) * 1000);
    const iso = date.toISOString().slice(0, 10);
    const day = iso.replaceAll("-", "");
    const weekday = holidays.includes(iso) ? 0 : date.getUTCDay();
    const active = new Set<string>();
    for (const [id, service] of Object.entries(calendar)) {
        if (service.exceptions[day] ?? (day >= service.start && day <= service.end && service.days[weekday])) active.add(id);
    }
    return active;
}

function checkThroughRun(line: string, prev: TrainTrip["stops"], next: TrainTrip["stops"]) {
    return prev.at(-1)![0] === next[0][0] && (prev.at(-1)![3] ?? "") === (next[0][3] ?? "")
        && (line !== "CCL" || prev.at(-2)?.[0] !== next[1]?.[0]);
}

export function getTrainJourney(
    line: string, index: number, stop: number, runs: TrainSchedule["runs"], patterns: TrainSchedule["patterns"],
    list?: TrainStation[], linked = true
): { destination: string; label: string; route: string[]; via?: string } {
    const headsigns = {
        CCL: ["CC9", "CC10", "CC13", "CC15", "CC17", "CC19", "CC22", "CC29", "CC33", "CC34"],
        BPLRT: { "Service A": "BP13", "Service B": "BP7" }, SKLRT: ["STC", "SE", "SW"], PGLRT: ["PTC", "PE", "PW"],
    };
    const [raw, offsets] = patterns[runs[index][2]], route = offsets.slice(stop + 1).map(item => item[0]), code = offsets[stop][0];
    let destination = raw, end = offsets.at(-1)![0];
    if (linked && line === "CCL") {
        const from = Number(offsets[0][0].slice(2)), to = Number(offsets[1][0].slice(2));
        const direction = ["Clockwise", "Anticlockwise"].includes(raw) ? raw
            : (from === 34 && to === 4) || (from !== 4 || to !== 34) && to > from ? "Anticlockwise" : "Clockwise";
        const visited = new Set([code]), seen = new Set([index]);
        let looped = false;
        for (let i = 0; i < route.length; i++) {
            if (visited.has(route[i])) { destination = direction; route.length = i + 1; looped = true; break; }
            visited.add(route[i]);
        }
        if (!looped) {
            let current = index, last = raw;
            while (runs[current][4] !== undefined) {
                const next = runs[current][4]!;
                if (seen.has(next)) { destination = direction; looped = true; break; }
                const prev = patterns[runs[current][2]][1], [dest, stops] = patterns[runs[next][2]];
                if (!checkThroughRun(line, prev, stops)) break;
                seen.add(next);
                for (let i = 1; i < stops.length; i++) {
                    route.push(stops[i][0]);
                    if (visited.has(stops[i][0])) { destination = direction; looped = true; break; }
                    visited.add(stops[i][0]);
                }
                if (looped) break;
                end = stops.at(-1)![0];
                last = dest;
                current = next;
            }
            if (!looped) destination = list?.find(item => item.code.split(" ").includes(end))?.english ?? last;
        }
    }
    const next = route[0], service = destination.replace(/^Choa Chu Kang /, "");
    const via = !next ? undefined
        : line === "CCL" && ["Clockwise", "Anticlockwise"].includes(destination)
            ? (destination === "Clockwise"
                ? headsigns.CCL.findLast(id => Number(id.slice(2)) < Number(code.slice(2))) ?? headsigns.CCL.at(-1)
                : headsigns.CCL.find(id => Number(id.slice(2)) > Number(code.slice(2))) ?? headsigns.CCL[0])
            : line === "BPLRT" && (service === "Service A" || service === "Service B")
                ? (/^BP[1-6]$/.test(code) && Number(next.slice(2)) > Number(code.slice(2)) ? headsigns.BPLRT[service] : next)
                : (line === "SKLRT" || line === "PGLRT") && headsigns[line].some(prefix => next.startsWith(prefix)) ? next : undefined;
    const tail = offsets.at(-1)![0];
    const label = destination === "Anticlockwise" ? `↺ ${destination}`
        : destination === "Clockwise" ? `↻ ${destination}`
            : list?.some(item => item.english === destination && item.code.split(" ").includes(tail)) ? `${tail} ${destination}` : destination;
    return { destination, label, route, via };
}

export function chainTrainRuns(
    runs: TrainSchedule["runs"], patterns: TrainSchedule["patterns"], turnaround = 600, dwell = 120
): { links: (number | undefined)[]; arrivals: Map<number, number>; platforms: Map<string, string> } {
    type Visit = { run: number; code: string; arr: number; dep: number; headsign: string; platform: string };
    type Group = { arrs: Visit[]; deps: Visit[]; bounded: boolean };
    const links: (number | undefined)[] = new Array(runs.length), arrivals = new Map<number, number>(), platforms = new Map<string, string>();
    const used = new Set<number>(), through = new Set<string>(), swaps = new Map<string, Set<string>>();
    const trains = new Map<string, Group>(), tracks = new Map<string, Group>();
    const bucket = (map: Map<string, Group>, key: string, bounded = false) =>
        map.get(key) ?? map.set(key, { arrs: [], deps: [], bounded }).get(key)!;

    for (let r = 0; r < runs.length; r++) {
        const [id, service, pattern, base] = runs[r], [headsign, stops] = patterns[pattern];
        const lrt = id.split("_")[0].endsWith("LRT"), train = lrt ? "" : id.split("_").at(-2) ?? "";
        for (let i = 0; i < stops.length; i++) {
            const [code, arr, dep, platform = ""] = stops[i], loop = ["Clockwise", "Anticlockwise"].includes(headsign);
            const visit = { run: i === 0 || i === stops.length - 1 ? r : -1, code, arr: base + arr, dep: base + dep, headsign, platform };
            const key = lrt ? `${service}\0${code}\0${platform}\0${headsign}` : `${service}\0${code}\0${platform || (loop ? headsign : "")}`;
            const bounded = !!platform && !platform.includes("/");
            if (i === 0) {
                if (train) bucket(trains, `${service}\0${code}\0${train}`).deps.push(visit);
                bucket(tracks, key, bounded).deps.push(visit);
            } else if (i === stops.length - 1) {
                if (train) bucket(trains, `${service}\0${code}\0${train}`).arrs.push(visit);
                bucket(tracks, key, bounded).arrs.push(visit);
            } else {
                if (platform) through.add(`${code}\0${platform}`);
                if (platform || loop) bucket(tracks, key, bounded).arrs.push(visit);
            }
        }
    }
    const match = ({ arrs, deps, bounded }: Group) => {
        if (!arrs.length || !deps.length) return;
        arrs.sort((a, b) => a.arr - b.arr || a.dep - b.dep);
        deps.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
        let cursor = 0;
        for (let i = 0; i < arrs.length; i++) {
            const a = arrs[i];
            if (a.run < 0 || links[a.run] !== undefined) continue;
            const ceiling = bounded && i + 1 < arrs.length ? arrs[i + 1].arr : Infinity;
            while (cursor < deps.length && deps[cursor].dep <= a.arr) cursor++;
            for (let j = cursor; j < deps.length && deps[j].dep < ceiling; j++) {
                const d = deps[j];
                if (used.has(d.run) || d.run === a.run) continue;
                const same = a.platform === d.platform;
                if (!same && d.arr > a.dep && d.dep > d.arr) continue;
                if (["Clockwise", "Anticlockwise"].includes(a.headsign) && a.headsign === d.headsign) {
                    if (!same || d.dep - a.arr > dwell) continue;
                } else if (d.dep - a.arr > turnaround) continue;
                links[a.run] = d.run;
                used.add(d.run);
                arrivals.set(d.run, a.arr);
                if (!same && a.platform && d.platform && !through.has(`${a.code}\0${a.platform}`) && !through.has(`${a.code}\0${d.platform}`)) {
                    const set = swaps.get(a.code) ?? swaps.set(a.code, new Set()).get(a.code)!;
                    for (const part of `${a.platform}/${d.platform}`.split("/")) set.add(part.trim());
                }
                break;
            }
        }
    };
    for (const group of trains.values()) match(group);
    for (const group of tracks.values()) match(group);
    for (const [code, set] of swaps) {
        const label = [...set].sort().join(" / ");
        for (const part of set) platforms.set(`${code}\0${part}`, label);
    }
    return { links, arrivals, platforms };
}

export function buildTrainTrips(line: string, schedule: TrainSchedule, group: TrainStation[] | undefined, now: number) {
    const linked = schedule.runs.some(run => run[4] !== undefined);
    return [-1, 0, 1].flatMap(offset => {
        const start = getSgtMidnight(now, offset), active = getActiveServices(schedule.calendar, start), list = [];
        const date = new Date((start + 28_800) * 1000).toISOString().slice(0, 10).replaceAll("-", "");
        for (let r = 0; r < schedule.runs.length; r++) {
            const [id, service, index, base] = schedule.runs[r];
            if (!active.has(service)) continue;
            const [, stops] = schedule.patterns[index];
            if (start + base > now + 3600 || start + base + stops.at(-1)![1] < now - 3600) continue;
            list.push({
                id, date, start: start + base, stops, lineCode: trainLines[line].prefixes[0],
                name: getTrainJourney(line, r, 0, schedule.runs, schedule.patterns, group, linked).label,
                run: Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2)),
            });
        }
        return list;
    });
}

export function collectTrainLegs(trips: TrainPattern[], trip: number, run: number, code: string, departure: number) {
    type Stop = { stop: string; arrival: number; departure: number; platform: string };
    type Leg = { key: string; pattern: TrainPattern; visit: TrainRun; stops: Stop[]; focus: number; start: number; end: number };
    const pattern = trips[trip], visit = pattern?.runs[run];
    if (!pattern || !visit) return;
    const seen = new Set<string>();
    let head: [number, number] = [trip, run];
    while (true) {
        const key = `${head[0]}:${head[1]}`, prev = trips[head[0]]?.runs[head[1]]?.[3];
        if (!prev || seen.has(key)) break;
        seen.add(key);
        head = prev;
    }
    const legs: Leg[] = [];
    seen.clear();
    let cur: [number, number] | null | undefined = head;
    while (cur) {
        const key = `${cur[0]}:${cur[1]}`;
        if (seen.has(key)) break;
        seen.add(key);
        const entry: TrainPattern | undefined = trips[cur[0]], item: TrainRun | undefined = entry?.runs[cur[1]];
        if (!entry || !item) break;
        const all = entry.stops.map(([stop, arr, dep, platform], i): Stop => ({
            stop, platform,
            arrival: (i === 0 && item[2] != null ? item[2] : item[0] + arr) * 1000,
            departure: (item[0] + dep) * 1000,
        }));
        const next = item[4] ? trips[item[4][0]] : undefined, follow = item[4] ? next?.runs[item[4][1]] : undefined;
        const first = next?.stops[0], last = all.at(-1);
        const same = Boolean(
            first && follow && last && first[0] === last.stop && first[3] === last.platform
            && (follow[0] + first[1]) * 1000 === last.arrival && (follow[0] + first[2]) * 1000 === last.departure
        );
        const stops = same ? all.slice(0, -1) : all;
        let focus = -1;
        if (cur[0] === trip && cur[1] === run) {
            const hit = stops.findIndex((row, i) => row.stop === code && (i === all.length - 1 ? row.arrival : row.departure) === departure);
            focus = hit >= 0 ? hit : stops.findIndex(row => row.stop === code);
        }
        legs.push({ key, pattern: entry, visit: item, stops, focus, start: all[0].departure, end: all.at(-1)!.arrival });
        cur = item[4];
    }
    return { pattern, visit, legs };
}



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
            const date = new Date((start + 28_800) * 1000).toISOString().slice(0, 10).replaceAll("-", "");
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
                        [start + base, number, arrivals.has(r) ? start + arrivals.get(r)! : null, null, null, id, date]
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
                    if (value + 3_600_000 > now) {
                        row.trains.push({
                            arrival: (start + (i === 0 && arrivals.has(r) ? arrivals.get(r)! : base + arrival)) * 1000,
                            departure: value, ...assign(r),
                        });
                        connect(r);
                    }
                }
                if (start + base + list.at(-1)![1] >= now / 1000 - 3600) assign(r);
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

export function buildStationRows<
    T extends DailyTimingRow & { week?: WeeklyTimingRow; times: (TrainTiming["trains"][number] & { delay?: number })[] },
>(
    code: string, day: number, daily: T[], all: WeeklyTimingRow[], weekly: boolean, time: number
) {
    const blocked = new Set<string>();
    const entries: T[] = weekly ? daily.filter(row => !row.terminating && !row.hidden) : daily.flatMap(row => {
        if (row.suspended) {
            if (row.terminating || row.hidden || blocked.has(row.platform)) return [];
            blocked.add(row.platform);
            return [{ ...row, times: [] }];
        }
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
            else entries.push({ ...row, day, first: 0, last: 0, trains: [], times: [], week: row } as unknown as T);
        }
        const ending = (row: T) => {
            if (row.last) return (Math.floor((row.last - day) / 60_000) + 1260) % 1440;
            const value = row.week?.[current]?.[1] ?? columns.map(key => row.week?.[key]?.[1]).find(Boolean);
            return value ? (Number(value.slice(0, 2)) * 60 + Number(value.slice(2)) + 1260) % 1440 : Infinity;
        };
        entries.sort((a, b) => compareNumeric(a.platform, b.platform) || ending(a) - ending(b) || a.destination.localeCompare(b.destination));
    } else {
        entries.sort((a, b) =>
            compareNumeric(a.platform, b.platform)
            || Math.max(time, a.times[0]?.arrival ?? Infinity) - Math.max(time, b.times[0]?.arrival ?? Infinity)
            || (a.times[0]?.departure ?? Infinity) - (b.times[0]?.departure ?? Infinity)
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



export function buildStationNearby(slug: string, index: SearchEntry[], videos: Video[]) {
    const origin = index.find(([, to]) => to === nodeHref("station", slug))?.[2];
    if (!origin || Array.isArray(origin[0])) return [];
    const aliases = (key: string) => {
        const rows = trainStations.get(key) ?? [];
        return [rows[0]?.english ?? key, ...buildStationCodes(rows)];
    };
    return index.flatMap(([, to, target]) => {
        if (!to.startsWith("/station/") || to === nodeHref("station", slug) || !target || Array.isArray(target[0])) return [];
        const key = to.slice("/station/".length), rows = trainStations.get(key);
        if (!rows) return [];
        const distance = getSearchDistance(origin as Coordinates, target);
        if (distance > 1000) return [];
        const video = videos.find(item => [aliases(slug), aliases(key)].every(list => list.some(name => {
            const title = item.title.toLowerCase();
            return name.includes(" ") ? title.includes(name.toLowerCase()) : title.split(/[^a-z0-9]+/).includes(name.toLowerCase());
        })));
        return [{ code: buildStationCodes(rows).join(" "), name: rows[0].english, distance, video: video?.videoId, services: [] as string[][] }];
    }).sort((a, b) => a.distance - b.distance);
}

export function formatTrainLine(line: string) {
    return line.replace(" MRT ", " ").replace(/ LRT Line$/, " LRT");
}

export function formatTrainHeading(pattern: Pick<TrainPattern, "lineCode" | "name" | "stops">) {
    if (/\b(?:[A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/.test(pattern.name)) return pattern.name;
    const end = pattern.stops.at(-1)?.[0];
    if (end && trainGraph.get(end)?.name.toLowerCase() === pattern.name.trim().toLowerCase()) return `${end} ${pattern.name}`;
    const code = getTrainStation(slugifyStation(pattern.name))?.flatMap(row => row.code.split(" "))
        .find(id => id.startsWith(pattern.lineCode));
    return code ? `${code} ${pattern.name}` : pattern.name;
}

export function buildTrainBrowse(mode: "all" | "mrt" | "lrt", line: string | undefined, search: string) {
    const list = line ? [getTrainLine(line)!]
        : mode === "all" ? stations : stations.filter(item => item.line.endsWith(` ${mode.toUpperCase()} Line`));
    return list.map(item => ({ ...item, stations: item.stations.filter(row => buildSearchMatch(search, [
        row.english, row.chinese, row.malay, row.tamil, row.code, row.code.replace(/\s/g, ""),
        row.english.split(/[^a-z0-9]+/i).map(word => word[0]).join(""),
    ])) })).filter(item => item.stations.length);
}

export function buildTrainNetwork<T extends { network: FeatureCollection; trips: { lineCode: string }[] }>(data: T, scope: string[]): T {
    return {
        ...data,
        network: { ...data.network, features: data.network.features.filter(item => scope.includes(item.properties?.line)) },
        trips: data.trips.filter(item => scope.some(id => trainLines[id].prefixes.includes(item.lineCode))),
    };
}

export function buildStationSchedules<T extends DailyTimingRow>(station: { codes: string[]; timings: T[] }, time: number) {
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

export function getTrainFocus(legs: NonNullable<ReturnType<typeof collectTrainLegs>>["legs"], time: number) {
    for (const leg of legs) {
        const index = leg.stops.findIndex(({ arrival, departure }, index) => !getTrainStatus(
            arrival, departure, time, leg.stops.length === leg.pattern.stops.length && index === leg.stops.length - 1
        ).passed);
        if (index >= 0) return { key: leg.key, index };
    }
}
