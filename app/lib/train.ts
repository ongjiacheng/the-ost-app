import stations from "../assets/stations.json";
import { slugifyStation } from "./format";
import { getActiveServices, getSgtMidnight } from "./time";

import type { Position } from "geojson";
import type { ThemeColorsType, TrainScheduleType, TrainStationType, TrainTimingType } from "../types";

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

export const trainThemeMap: Record<string, ThemeColorsType> = {
    JR: { light: "#0099AA", dark: "#4ED2E4" }, JS: { light: "#0099AA", dark: "#4ED2E4" },
    JE: { light: "#0099AA", dark: "#4ED2E4" }, JW: { light: "#0099AA", dark: "#4ED2E4" },
    CR: { light: "#70A200", dark: "#B8D76B" }, CP: { light: "#70A200", dark: "#B8D76B" },
    EW: { light: "#009645", dark: "#71CE8D" }, CG: { light: "#009645", dark: "#71CE8D" },
    NS: { light: "#E23716", dark: "#FC8061" }, NE: { light: "#8600A3", dark: "#C360C7" },
    CC: { light: "#FA9F0D", dark: "#FCD452" }, DT: { light: "#0070D6", dark: "#5BB1FA" },
    TE: { light: "#C46F26", dark: "#E49E6C" }, BP: { light: "#5F6C5D", dark: "#9CAA9A" },
    ST: { light: "#5F6C5D", dark: "#9CAA9A" }, SE: { light: "#5F6C5D", dark: "#9CAA9A" },
    SW: { light: "#5F6C5D", dark: "#9CAA9A" }, PT: { light: "#5F6C5D", dark: "#9CAA9A" },
    PE: { light: "#5F6C5D", dark: "#9CAA9A" }, PW: { light: "#5F6C5D", dark: "#9CAA9A" },
};

export const lightTrainLines = new Set(["CC", "CR", "CP"]);
export const separateStations = new Set(["BP6", "DT1", "EW2", "DT32", "NS21", "DT11"]);
export const mixedPlatforms: Record<string, string> = {
    NE1: "A / B", NE18: "A / B", DT1: "A / B", DT37: "A / B", TE1: "A / B", TE31: "C / D",
};

export const trainLoadMap = {
    l: { label: "Low", color: "#288447" }, m: { label: "Moderate", color: "#d78100" },
    h: { label: "High", color: "#cf3535" }, NA: { label: "Unavailable", color: "#81878d" },
};

export const trainStations = stations.flatMap(group => group.stations).reduce((map, station) => {
    const slug = slugifyStation(station.english);
    return map.set(slug, [...(map.get(slug) ?? []), station]);
}, new Map<string, TrainStationType[]>());

export function getTrainLine(line: string) {
    const prefix = trainLines[line]?.prefixes[0];
    return prefix ? stations.find(group => group.stations.some(station => station.code.startsWith(prefix))) : undefined;
}

export function getTrainJourney(
    line: string, index: number, stop: number, runs: TrainScheduleType["runs"], patterns: TrainScheduleType["patterns"],
    list?: TrainStationType[], linked = true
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
                if (prev.at(-1)![0] !== stops[0][0] || (prev.at(-1)![3] ?? "") !== (stops[0][3] ?? "") || prev.at(-2)?.[0] === stops[1]?.[0]) break;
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
    runs: TrainScheduleType["runs"], patterns: TrainScheduleType["patterns"], turnaround = 600, dwell = 120
): (number | undefined)[] {
    type Visit = { run: number; arr: number; dep: number; headsign: string; platform: string };
    type Group = { arrs: Visit[]; deps: Visit[] };
    const next: (number | undefined)[] = new Array(runs.length);
    const used = new Set<number>(), trains = new Map<string, Group>(), platforms = new Map<string, Group>(), nodes = new Map<string, Group>();
    const bucket = (map: Map<string, Group>, key: string) => map.get(key) ?? map.set(key, { arrs: [], deps: [] }).get(key)!;

    for (let r = 0; r < runs.length; r++) {
        const [id, service, pattern, base] = runs[r], [headsign, stops] = patterns[pattern];
        const train = id.split("_")[0].endsWith("LRT") ? "" : id.split("_").at(-2) ?? "";
        for (let i = 0; i < stops.length; i++) {
            const [code, arr, dep, raw = ""] = stops[i], platform = mixedPlatforms[code] ?? raw;
            const loop = ["Clockwise", "Anticlockwise"].includes(headsign);
            const key = `${service}\0${code}\0${platform || (loop ? `\0${headsign}` : "")}`;
            const visit = { run: i === 0 || i === stops.length - 1 ? r : -1, arr: base + arr, dep: base + dep, headsign, platform };
            if (i === 0) {
                if (train) bucket(trains, `${service}\0${code}\0${train}`).deps.push(visit);
                bucket(platforms, key).deps.push(visit);
                bucket(nodes, `${service}\0${code}`).deps.push(visit);
            } else if (i === stops.length - 1) {
                if (train) bucket(trains, `${service}\0${code}\0${train}`).arrs.push(visit);
                bucket(platforms, key).arrs.push(visit);
                bucket(nodes, `${service}\0${code}`).arrs.push(visit);
            } else if (platform || loop) bucket(platforms, key).arrs.push(visit);
        }
    }
    const match = (arrs: Visit[], deps: Visit[], bounded: boolean, cross: boolean) => {
        if (!arrs.length || !deps.length) return;
        arrs.sort((a, b) => a.arr - b.arr || a.dep - b.dep);
        deps.sort((a, b) => a.dep - b.dep || a.arr - b.arr);
        let cursor = 0;
        for (let i = 0; i < arrs.length; i++) {
            const a = arrs[i];
            if (a.run < 0 || next[a.run] !== undefined) continue;
            const ceiling = bounded && i + 1 < arrs.length ? arrs[i + 1].arr : Infinity;
            while (cursor < deps.length && deps[cursor].dep < a.arr) cursor++;
            let best: Visit | undefined;
            for (let j = cursor; j < deps.length && deps[j].dep < ceiling; j++) {
                const d = deps[j];
                if (used.has(d.run) || d.run === a.run || d.arr < a.arr) continue;
                if (cross && a.platform && d.platform && a.platform === d.platform) continue;
                if (["Clockwise", "Anticlockwise"].includes(a.headsign) && a.headsign === d.headsign) {
                    if (!cross && d.dep - a.arr <= dwell) { best = d; break; }
                    continue;
                }
                if (!best && d.dep > a.arr && d.dep - a.arr <= turnaround) { best = d; if (cross) break; }
            }
            if (best) { next[a.run] = best.run; used.add(best.run); }
        }
    };
    for (const { arrs, deps } of trains.values()) match(arrs, deps, false, false);
    for (const [key, { arrs, deps }] of platforms) match(arrs, deps, !key.endsWith("\0") && !key.includes("/"), false);
    for (const { arrs, deps } of nodes.values()) match(arrs, deps, false, true);
    return next;
}

export function buildTrainTrips(line: string, schedule: TrainScheduleType, group: TrainStationType[] | undefined, now: number) {
    const linked = schedule.runs.some(run => run[4] !== undefined);
    return [-1, 0, 1].flatMap(offset => {
        const start = getSgtMidnight(now, offset), active = getActiveServices(schedule.calendar, start), list = [];
        for (let r = 0; r < schedule.runs.length; r++) {
            const [id, service, index, base] = schedule.runs[r];
            if (!active.has(service)) continue;
            const [, stops] = schedule.patterns[index];
            if (start + base > now + 3600 || start + base + stops.at(-1)![1] < now) continue;
            list.push({
                id, start: start + base, stops, lineCode: trainLines[line].prefixes[0],
                name: getTrainJourney(line, r, 0, schedule.runs, schedule.patterns, group, linked).label,
                run: Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2)),
            });
        }
        return list;
    });
}

export function buildTrainTimings(codes: string[], schedules: { line: string; schedule: TrainScheduleType }[], now: number) {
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
    const midnight = getSgtMidnight(now / 1000);
    const weekly: (NonNullable<TrainScheduleType["timings"]>[string][number] & { code: string; to?: string; regular: boolean })[] = [];
    const timings = new Map<string, TrainTimingType & { to?: string; via?: string; regular: boolean }>();
    const patterns = new Map<string, { lineCode: string; name: string; stops: [string, number, number][]; runs: [number, number][] }>();
    const locations = new Map<string, { coordinates: Position; lineCode: string }>();
    const platforms = new Map<string, { coordinates: Position; letters: Map<string, Set<string>> }>();

    for (const { line, schedule } of schedules) {
        const prefix = trainLines[line].prefixes[0], group = getTrainLine(line);
        const linked = schedule.runs.some(run => run[4] !== undefined), arrivals = new Map<number, number>(), routes = new Map<string, string[]>();
        const links = !line.endsWith("LRT") ? chainTrainRuns(schedule.runs, schedule.patterns) : schedule.runs.map(run => run[4]);
        for (let r = 0; r < schedule.runs.length; r++) {
            const [, , index, base] = schedule.runs[r], next = links[r], [, list] = schedule.patterns[index];
            if (next !== undefined) {
                const [last, arrival, , target = ""] = list.at(-1)!, [first, , , origin = ""] = schedule.patterns[schedule.runs[next][2]][1][0];
                if (last === first && (mixedPlatforms[last] ?? target) === (mixedPlatforms[first] ?? origin)) arrivals.set(next, base + arrival);
            }
            for (let i = 0; i < list.length - 1; i++) {
                const code = list[i][0];
                if (!codes.includes(code)) continue;
                const { destination: dest, route, via } = getTrainJourney(line, r, i, schedule.runs, schedule.patterns, group?.stations, linked);
                const key = `${code}\0${dest}\0${via ?? ""}`;
                if ((routes.get(key)?.length ?? 0) < route.length) routes.set(key, route);
            }
        }
        const types = ["WD", "SAT", "SUN"] as const;
        const minutes = (time: string) => (Number(time.slice(0, 2)) * 60 + Number(time.slice(2)) + 1260) % 1440;
        for (const code of codes) {
            const items = (schedule.timings?.[code] ?? []).filter(row =>
                !row.terminating && (!routes.size || routes.has(`${code}\0${row.destination}\0${row.via ?? ""}`))
            ).map(row => ({
                ...row, platform: mixedPlatforms[code] ?? row.platform, route: routes.get(`${code}\0${row.destination}\0${row.via ?? ""}`) ?? [],
            }));
            for (const { destination, via, route, ...row } of items) {
                const filtered: typeof row = { platform: row.platform };
                for (const type of types) {
                    const pair = row[type];
                    if (pair && !items.some(other =>
                        other[type] && route.length > 0 && route.length < other.route.length
                        && route.every((stop, k) => other.route[k] === stop) && minutes(other[type][1]) >= minutes(pair[1])
                    )) filtered[type] = pair;
                }
                if (!types.some(type => filtered[type])) continue;
                weekly.push({
                    ...filtered, code, via,
                    to: via ?? group?.stations.find(s => s.english === destination.split(" Service ")[0])?.code.split(" ")
                        .find(id => id.startsWith(code.slice(0, 2))),
                    destination: via ? destination.replace(/^(?:Choa Chu Kang|Sengkang|Punggol) /i, "") : destination,
                    regular: terminus[line]?.some(name => name.toLowerCase() === destination.toLowerCase()) ?? false,
                });
            }
        }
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
        const daily = new Map<string, { row: TrainTimingType & { to?: string; via?: string; regular: boolean }; route: string[] }[]>();
        for (const start of [midnight - 86400, midnight, midnight + 86400]) {
            const active = getActiveServices(schedule.calendar, start);
            for (let r = 0; r < schedule.runs.length; r++) {
                const [id, service, index, base] = schedule.runs[r], next = links[r];
                if (!active.has(service)) continue;
                const [, list] = schedule.patterns[index];
                for (let i = 0; i < (next !== undefined && arrivals.has(next) ? list.length - 1 : list.length); i++) {
                    const [code, arrival, departure, raw = ""] = list[i], platform = mixedPlatforms[code] ?? raw;
                    if (!codes.includes(code)) continue;
                    const terminating = i === list.length - 1;
                    const { destination: dest, route, via } = getTrainJourney(line, r, i, schedule.runs, schedule.patterns, group?.stations, linked);
                    const key = JSON.stringify([start, code, platform, dest, via, terminating || undefined]);
                    const value = (start + base + (terminating ? arrival : departure)) * 1000;
                    let row = timings.get(key);
                    if (!row) {
                        row = {
                            code, day: start * 1000, platform, via, ...(terminating && { terminating }), first: value, last: value, trains: [],
                            to: via ?? group?.stations.find(s => s.english === dest.split(" Service ")[0])?.code.split(" ")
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
                            arrival: (start + (i === 0 ? (arrivals.get(r) ?? base + departure) : base + arrival)) * 1000, departure: value,
                        });
                    }
                }
                if (start + base + list.at(-1)![1] < now / 1000) continue;
                const { destination: dest, label } = getTrainJourney(line, r, 0, schedule.runs, schedule.patterns, group?.stations, linked);
                const key = `${line}:${index}:${dest}`;
                (patterns.get(key) ?? patterns.set(key, {
                    lineCode: prefix, name: label, stops: list.map(([code, a, d]): [string, number, number] => [code, a, d]), runs: [],
                }).get(key)!).runs.push([start + base, Number(id.split("_").at(line.endsWith("LRT") ? -1 : -2))]);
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
    const grouped = new Map<string, { arrival: number; departure: number }[]>();
    for (const row of timings.values()) {
        row.trains.sort((a, b) => a.departure - b.departure);
        if (!row.platform || row.platform.includes("/")) continue;
        const key = `${row.code}\0${row.platform}`;
        (grouped.get(key) ?? grouped.set(key, []).get(key)!).push(...row.trains);
    }
    for (const list of grouped.values()) {
        list.sort((a, b) => a.departure - b.departure);
        for (let i = 1; i < list.length; i++) if (list[i].arrival < list[i - 1].departure) list[i].arrival = list[i - 1].departure;
    }
    return {
        weekly, timings: [...timings.values()], trips: [...patterns.values()], locations,
        platformGroups: [...platforms.values()].map(({ coordinates, letters }) => ({
            coordinates,
            labels: [...letters].flatMap(([prefix, values]) => [...values].map(label => ({ lineCode: prefix, label })))
                .sort((a, b) => a.label.localeCompare(b.label)),
        })),
    };
}
