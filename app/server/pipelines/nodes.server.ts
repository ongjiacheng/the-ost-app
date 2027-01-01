import nearbyStations from "../../assets/nearby_stations.json";
import stations from "../../assets/stations.json";
import { compareNumeric, slugifyStation } from "../../lib/format";
import { trainLines } from "../../lib/train/catalog";
import { saveJson, type Bucket } from "../storage.server";
import type { BusGeoJson, BusRoute, StopIndex } from "../../lib/bus/types";
import type { StationIndex, TrainSchedule } from "../../lib/train/types";

type Line = { line: string; locations: TrainSchedule["locations"]; exits: NonNullable<TrainSchedule["exits"]> };

function buildStationIndexes(trains: Line[]) {
    const map = new Map<string, StationIndex>(), points = new Map<string, StopIndex["nearby"][number]["points"]>();
    for (const { line, locations, exits } of trains) {
        for (const { english: name, code } of stations.flatMap(group => group.stations)) {
            const codes = code.split(" ");
            if (!trainLines[line].prefixes.includes(codes[0].slice(0, 2))) continue;
            const coordinates = codes.map(id => locations[id]).find(Boolean);
            if (!map.has(name)) {
                map.set(name, { name, codes: [], lines: [], coordinates, exits: [], stops: [], stations: [] });
                points.set(name, []);
            }
            const station = map.get(name)!;
            station.codes.push(...codes);
            if (!station.lines.includes(line)) station.lines.push(line);
            for (const id of codes) for (const exit of exits[id] ?? []) {
                if (!station.exits.some(item => item.code === exit.code)) station.exits.push(exit);
            }
            if (coordinates) { station.coordinates ??= coordinates; points.get(name)!.push({ code: codes[0], coordinates }); }
        }
    }
    return { map, points };
}

function buildStopIndexes(stops: BusGeoJson, files: Map<string, BusRoute>, { map, points }: ReturnType<typeof buildStationIndexes>) {
    const nearby = new Map<string, (typeof nearbyStations)[number][]>();
    for (const station of nearbyStations) {
        (nearby.get(station.BusStopCode) ?? nearby.set(station.BusStopCode, []).get(station.BusStopCode)!).push(station);
    }
    const indexes = new Map<string, StopIndex | StationIndex>();
    for (const { properties, geometry } of stops.features) {
        const { code, services } = properties;
        const index: Required<StopIndex> = {
            ...properties, schedules: {}, coordinates: geometry.coordinates, nearby: [], routes: [], roads: [], stations: [],
        };
        for (const row of nearby.get(code) ?? []) {
            const station = map.get(row.StnName);
            if (!station) continue;
            const entry = index.nearby.find(item => item.name === station.name && item.code === row.StnCode);
            if (!entry) index.nearby.push({ code: row.StnCode, name: station.name, exits: [row.StnExit], points: points.get(station.name)! });
            else if (!entry.exits.includes(row.StnExit)) entry.exits.push(row.StnExit);
            const match = station.stops.find(item => item.code === code);
            if (!match) station.stops.push({ code, name: index.name, coordinates: index.coordinates, exits: [row.StnExit], services });
            else if (!match.exits.includes(row.StnExit)) match.exits.push(row.StnExit);
        }
        const roads = new Map<string, Set<string>>(), destinations = new Map<string, Set<string>>();
        for (const service of services) {
            const route = files.get(service)!, seen = new Set<string>();
            const visits = route.stops.flatMap((stop, i) => {
                if (stop.BusStopCode !== code) return [];
                const direction = route.services.find(item => item.Direction === stop.Direction);
                const { WD_FirstBus, WD_LastBus, SAT_FirstBus, SAT_LastBus, SUN_FirstBus, SUN_LastBus } = stop;
                const timing = {
                    origin: direction?.OriginCode, destination: direction?.DestinationCode,
                    WD_FirstBus, WD_LastBus, SAT_FirstBus, SAT_LastBus, SUN_FirstBus, SUN_LastBus,
                };
                const streets = new Set<string>(), leg = [];
                for (let j = i + 1; j < route.stops.length; j++) {
                    const next = route.stops[j];
                    if (next.Direction !== stop.Direction) break;
                    leg.push(next.BusStopCode);
                    if (next.BusStopCode === code) break;
                    streets.add(next.RoadName);
                    if (next.BusStopCode === timing.destination) break;
                }
                const key = JSON.stringify([timing, leg]), hidden = !leg.length || seen.has(key);
                seen.add(key);
                return [{ timing, destination: direction?.DestinationName, roads: streets, hidden }];
            });
            const boarding = visits.filter(visit => !visit.hidden);
            index.schedules[service] = visits.map(({ timing, destination, roads: streets, hidden }) => {
                if (hidden) return { ...timing, hidden };
                if (boarding.length < 2) return timing;
                if (destination && boarding.every(other => other.roads === streets || other.destination !== destination)) {
                    return { ...timing, label: `to ${destination}` };
                }
                const road = [...streets].find(name => boarding.every(other => other.roads === streets || !other.roads.has(name)));
                return { ...timing, label: road && `via ${road}` };
            });
            for (const direction of new Set(route.stops.map(row => row.Direction))) {
                const path = route.stops.filter(row => row.Direction === direction), start = path.findIndex(row => row.BusStopCode === code);
                if (start < 0) continue;
                index.routes.push({
                    service, direction, distance: path[start].Distance, origin: [path[0].Longitude, path[0].Latitude],
                    endpoint: start === path.length - 1 ? "end" : start === 0 ? "start" : undefined,
                });
                for (const row of path.slice(start + 1)) {
                    (roads.get(row.RoadName) ?? roads.set(row.RoadName, new Set()).get(row.RoadName)!).add(service);
                    for (const name of row.StnName) (destinations.get(name) ?? destinations.set(name, new Set()).get(name)!).add(service);
                }
            }
        }
        index.roads = [...roads].sort(([a], [b]) => a.localeCompare(b)).map(([name, set]) => ({ name, services: [...set] }));
        for (const [name, set] of [...destinations].sort(([a], [b]) => a.localeCompare(b))) {
            const station = map.get(name);
            if (station) index.stations.push({ name, code: station.codes.join(" "), services: [...set], points: points.get(name) });
        }
        indexes.set(`stop/${code}.json`, index);
    }
    return indexes;
}

export async function buildNodeIndexes(bucket: Bucket, emit?: (message: string) => void) {
    const [[data], [list]] = await Promise.all([bucket.file("bus.geojson").download(), bucket.getFiles({ prefix: "bus/" })]);
    const stops: BusGeoJson = JSON.parse(data.toString());
    const targets = list.filter(file => /^bus\/\d+[A-Za-z]?\.json$/.test(file.name));
    const total = targets.length + Object.keys(trainLines).length;
    let loaded = 0;
    emit?.(`Downloading (0/${total})...`);
    const files = new Map<string, BusRoute>(await Promise.all(targets.map(async file => {
        const [raw] = await file.download();
        emit?.(`Downloading (${++loaded}/${total})...`);
        return [file.name.slice(4, -5), JSON.parse(raw.toString()) as BusRoute] as const;
    })));
    const trains = await Promise.all(Object.keys(trainLines).map(async line => {
        const [timetable] = await bucket.file(`train/${line}.json`).download();
        emit?.(`Downloading (${++loaded}/${total})...`);
        const schedule: TrainSchedule = JSON.parse(timetable.toString());
        return { line, locations: schedule.locations, exits: schedule.exits ?? {} };
    }));
    const nodes = buildStationIndexes(trains), indexes = buildStopIndexes(stops, files, nodes);
    for (const station of nodes.map.values()) {
        const destinations = new Map<string, Set<string>>();
        for (const { code } of station.stops) {
            for (const destination of indexes.get(`stop/${code}.json`)!.stations) {
                if (destination.name === station.name) continue;
                const set = destinations.get(destination.name) ?? destinations.set(destination.name, new Set()).get(destination.name)!;
                for (const service of destination.services) set.add(service);
            }
        }
        for (const [name, set] of [...destinations].sort(([a], [b]) => a.localeCompare(b))) {
            station.stations.push({ name, code: nodes.map.get(name)!.codes.join(" "), services: [...set].sort(compareNumeric) });
        }
        indexes.set(`station/${slugifyStation(station.name)}.json`, station);
    }
    const outputs = [...indexes];
    emit?.(`Uploading (0/${outputs.length})...`);
    for (let i = 0; i < outputs.length; i += 50) {
        await Promise.all(outputs.slice(i, i + 50).map(([name, item]) => saveJson(bucket, name, item, { resumable: false })));
        emit?.(`Uploading (${Math.min(i + 50, outputs.length)}/${outputs.length})...`);
    }
}
