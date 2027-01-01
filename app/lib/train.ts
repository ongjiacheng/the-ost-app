import stations from "../assets/stations.json";
import { slugifyStation } from "./format";
import { getActiveServices, getSgtMidnight } from "./time";

import type { Position } from "geojson";
import type { ThemeColorsType, TrainPatternType, TrainScheduleType, TrainStationType, TrainTimingType, TrainTripType } from "../types";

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

export const trainLoadMap = {
    l: { label: "Low", color: "#288447" }, m: { label: "Medium", color: "#d78100" },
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

function checkThroughRun(line: string, prev: TrainTripType["stops"], next: TrainTripType["stops"]) {
    return prev.at(-1)![0] === next[0][0] && (prev.at(-1)![3] ?? "") === (next[0][3] ?? "")
        && (line !== "CCL" || prev.at(-2)?.[0] !== next[1]?.[0]);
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
    runs: TrainScheduleType["runs"], patterns: TrainScheduleType["patterns"], turnaround = 600, dwell = 120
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
    const patterns = new Map<string, number>(), trips: TrainPatternType[] = [];
    const locations = new Map<string, { coordinates: Position; lineCode: string }>();
    const platforms = new Map<string, { coordinates: Position; letters: Map<string, Set<string>> }>();

    for (const { line, schedule } of schedules) {
        const prefix = trainLines[line].prefixes[0], group = getTrainLine(line), routes = new Map<string, string[]>();
        const linked = schedule.runs.some(run => run[4] !== undefined);
        const { links, arrivals, platforms: merged } = chainTrainRuns(schedule.runs, schedule.patterns);
        for (let r = 0; r < schedule.runs.length; r++) {
            const [, list] = schedule.patterns[schedule.runs[r][2]];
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
                ...row, platform: merged.get(`${code}\0${row.platform}`) ?? row.platform,
                route: routes.get(`${code}\0${row.destination}\0${row.via ?? ""}`) ?? [],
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
                const { destination: dest, label } = getTrainJourney(line, r, 0, schedule.runs, schedule.patterns, group?.stations, linked);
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
                    const { destination: dest, route, via } = getTrainJourney(line, r, i, schedule.runs, schedule.patterns, group?.stations, linked);
                    const key = JSON.stringify(terminating ? [start, code, platform] : [start, code, platform, dest, via]);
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
