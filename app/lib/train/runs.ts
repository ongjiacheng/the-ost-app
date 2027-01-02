import holidays from "../../assets/holidays.json";
import { getSgtMidnight } from "../time";
import { trainLines } from "./catalog";
import type { TrainPattern, TrainRun, TrainSchedule, TrainStation, TrainTrip } from "./types";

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
