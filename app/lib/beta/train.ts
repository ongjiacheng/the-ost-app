import type { FeatureCollection } from "geojson";
import stations from "../../assets/stations.json";
import { slugifyStation } from "../format";
import { getSearchDistance, type Coordinates, type SearchEntry } from "../search";
import { getSgtMidnight } from "../time";
import { getTrainLine, getTrainStation, stationCodes, trainGraph, trainLines, trainStations } from "../train/catalog";
import { getTrainStatus, type DailyTimingRow, type WeeklyTimingRow } from "../train/timings";
import type { collectTrainLegs } from "../train/runs";
import type { TrainPattern } from "../train/types";
import { nodeHref } from "../transport";
import { buildSearchMatch } from "./browse";
import type { Video } from "../video";

const walking = [...trainStations.values()].flatMap(rows => [...new Set(rows.map(row => row.english))].map(name => ({
    codes: stationCodes(rows), pattern: new RegExp(`(?<![a-z0-9])${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z0-9])`, "gi"),
})));

export function buildStationNearby(slug: string, index: SearchEntry[], videos: Video[]) {
    const origin = index.find(([, to]) => to === nodeHref("station", slug))?.[2];
    if (!origin || Array.isArray(origin[0])) return [];
    const aliases = (key: string) => {
        const rows = trainStations.get(key) ?? [];
        return [rows[0]?.english ?? key, ...stationCodes(rows)];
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
        return [{ code: stationCodes(rows).join(" "), name: rows[0].english, distance, video: video?.videoId, services: [] as string[][] }];
    }).sort((a, b) => a.distance - b.distance);
}

export function formatTrainLine(line: string) {
    return line.replace(/ (?:MRT|LRT)\b/, "");
}

export function formatTrainHeading(pattern: Pick<TrainPattern, "lineCode" | "name" | "stops">) {
    if (/\b(?:[A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/.test(pattern.name)) return pattern.name;
    const end = pattern.stops.at(-1)?.[0];
    if (end && trainGraph.get(end)?.name.toLowerCase() === pattern.name.trim().toLowerCase()) return `${end} ${pattern.name}`;
    const code = getTrainStation(slugifyStation(pattern.name))?.flatMap(row => row.code.split(" "))
        .find(id => id.startsWith(pattern.lineCode));
    return code ? `${code} ${pattern.name}` : pattern.name;
}

export function buildTrainBrowse(lrt: boolean, line: string | undefined, search: string) {
    return (line ? [getTrainLine(line)!] : stations.filter(item => item.line.endsWith(` ${lrt ? "LRT" : "MRT"} Line`)))
        .map(item => ({ ...item, stations: item.stations.filter(row => buildSearchMatch(search, [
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

export function buildWalkingText(title: string) {
    const clean = title.replace(/\s*\bMRT\b(?!\s+Line\b)/gi, ""), text = clean.replace(/[–—]/g, "-");
    const explicit = new Set(clean.match(/\b(?:[A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g));
    const rows = walking.flatMap(({ codes, pattern }) => [...text.matchAll(pattern)].flatMap(match => {
        const end = match.index + match[0].length;
        return /^\s+(?:(?:MRT|LRT)\s+)?Line\b/i.test(text.slice(end)) ? [] : [{ codes, index: match.index, end }];
    })).sort((a, b) => b.end - b.index - (a.end - a.index) || a.index - b.index);
    const matches: typeof rows = [], seen = new Set<string>();
    for (const row of rows) if (!matches.some(match => row.index < match.end && row.end > match.index)) matches.push(row);
    const parts: { text: string; code?: string }[] = [];
    let index = 0;
    for (const row of matches.sort((a, b) => a.index - b.index)) {
        const code = row.codes.join(" ");
        if (seen.has(code) || row.codes.some(id => explicit.has(id))) continue;
        if (row.index > index) parts.push({ text: clean.slice(index, row.index) });
        parts.push({ text: clean.slice(row.index, row.end), code });
        seen.add(code);
        index = row.end;
    }
    if (index < clean.length) parts.push({ text: clean.slice(index) });
    return parts;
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
