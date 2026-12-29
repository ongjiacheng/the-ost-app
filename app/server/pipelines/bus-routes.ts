import nearbyStations from "../../assets/nearby_stations.json";
import stations from "../../assets/stations.json";
import { lines } from "../../constants";
import { compareNumeric, expandRoadName, slugifyStation } from "../../lib/format";
import { fetchDatamallPaginated } from "../datamall";
import { saveJson, type Bucket } from "../storage";

import type { BusDatamallType, BusGeoJsonType, BusRouteType, BusStopType, StationIndexType, StopIndexType, TrainScheduleType } from "../../types";

export async function buildBusRoutes(bucket: Bucket, emit?: (message: string) => void) {
    let loaded = 0;
    emit?.("Downloading (0/3)...");
    const track = <T,>(promise: Promise<T>) => promise.then(result => {
        emit?.(`Downloading (${++loaded}/3)...`);
        return result;
    });
    const [routes, stops, services] = await Promise.all([
        track(fetchDatamallPaginated<BusDatamallType["route"]>(process.env.DATAMALL_BUS_ROUTES_URL!)),
        track(fetchDatamallPaginated<BusDatamallType["stop"]>(process.env.DATAMALL_BUS_STOPS_URL!)),
        track(fetchDatamallPaginated<BusDatamallType["service"]>(process.env.DATAMALL_BUS_SERVICES_URL!)),
    ]);
    const stopsByCode = new Map(stops.map(stop => [stop.BusStopCode, stop]));
    const files = new Map<string, BusRouteType>();
    for (const service of services) {
        if (!/^\d+[A-Za-z]?$/.test(service.ServiceNo)) continue;
        if (!service.OriginCode && !service.DestinationCode &&
            !routes.some(route => route.ServiceNo === service.ServiceNo && route.Direction === service.Direction)) continue;
        const file = files.get(service.ServiceNo) ?? { services: [], stops: [] };
        file.services.push({
            ...service,
            OriginName: stopsByCode.get(service.OriginCode)!.Description,
            DestinationName: stopsByCode.get(service.DestinationCode)!.Description,
        });
        files.set(service.ServiceNo, file);
    }
    const stationsByStop = new Map<string, (typeof nearbyStations)[number][]>();
    for (const station of nearbyStations) {
        const list = stationsByStop.get(station.BusStopCode) ?? [];
        list.push(station);
        stationsByStop.set(station.BusStopCode, list);
    }
    const busRoutes = new Map<string, { name: string; stop: BusStopType }>();
    const altRoutes = new Map<string, Map<string, [number, string]>>();
    for (const route of routes) {
        const [, no, suffix] = /^(\d+)([A-Za-z]?)$/.exec(route.ServiceNo) ?? [];
        if (!no) continue;
        const serviceNo = Number(no);
        const nearby = stationsByStop.get(route.BusStopCode) ?? [];
        const stop = stopsByCode.get(route.BusStopCode)!;
        busRoutes.set(`${route.ServiceNo}|${route.Direction}|${route.StopSequence}`, {
            name: route.ServiceNo,
            stop: {
                AltSvcNo: [],
                AltSvcSuffix: [],
                BusStopCode: route.BusStopCode,
                BusStopName: stop.Description,
                Direction: route.Direction,
                Distance: route.Distance,
                Latitude: stop.Latitude,
                Longitude: stop.Longitude,
                Operator: route.Operator,
                RoadName: expandRoadName(stop.RoadName),
                SAT_FirstBus: route.SAT_FirstBus,
                SAT_LastBus: route.SAT_LastBus,
                ServiceNo: serviceNo,
                ServiceSuffix: suffix,
                StnCode: nearby.map(s => s.StnCode),
                StnExit: nearby.map(s => s.StnExit),
                StnName: nearby.map(s => s.StnName),
                StopSequence: route.StopSequence,
                SUN_FirstBus: route.SUN_FirstBus,
                SUN_LastBus: route.SUN_LastBus,
                WD_FirstBus: route.WD_FirstBus,
                WD_LastBus: route.WD_LastBus,
            },
        });
        let alt = altRoutes.get(route.BusStopCode);
        if (!alt) altRoutes.set(route.BusStopCode, alt = new Map());
        alt.set(route.ServiceNo, [serviceNo, suffix]);
    }

    const sortedAltRoutes = new Map([...altRoutes].map(([stopCode, map]) => [
        stopCode,
        [...map.values()].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1])),
    ]));
    for (const { name, stop: row } of [...busRoutes.values()].sort((a, b) =>
        a.stop.Direction - b.stop.Direction || a.stop.StopSequence - b.stop.StopSequence)) {
        const alt = sortedAltRoutes.get(row.BusStopCode)!;
        row.AltSvcNo = alt.map(a => a[0]);
        row.AltSvcSuffix = alt.map(a => a[1]);
        files.get(name)!.stops.push(row);
    }
    for (const file of files.values()) file.services.sort((a, b) => a.Direction - b.Direction);
    const busStops: BusGeoJsonType = {
        type: "FeatureCollection",
        features: stops.map(stop => ({
            type: "Feature",
            id: stop.BusStopCode,
            properties: {
                code: stop.BusStopCode,
                name: stop.Description,
                road: stop.RoadName,
                services: sortedAltRoutes.get(stop.BusStopCode)?.map(([no, suffix]) => `${no}${suffix}`) ?? [],
            },
            geometry: { type: "Point", coordinates: [stop.Longitude, stop.Latitude] },
        })),
    };
    const uploads = [...files.entries()].map(([name, data]) => [`bus/${name}.json`, data] as const);
    const total = uploads.length + 2;
    emit?.(`Uploading (0/${total})...`);
    await Promise.all([
        saveJson(bucket, "bus.geojson", busStops, { resumable: false }),
        saveJson(bucket, "bus/services.json", Object.fromEntries([...files].map(([name, { services: list }]) => [name, list])), { resumable: false }),
    ]);
    emit?.(`Uploading (2/${total})...`);
    for (let i = 0; i < uploads.length; i += 50) {
        await Promise.all(uploads.slice(i, i + 50).map(([name, data]) =>
            saveJson(bucket, name, data, { resumable: false })));
        emit?.(`Uploading (${Math.min(i + 50, uploads.length) + 2}/${total})...`);
    }
}

export async function buildStopIndexes(bucket: Bucket, emit?: (message: string) => void) {
    emit?.("Downloading (0/1)...");
    const [[data], [list]] = await Promise.all([
        bucket.file("bus.geojson").download(),
        bucket.getFiles({ prefix: "bus/" }),
    ]);
    const stops: BusGeoJsonType = JSON.parse(data.toString());
    const targets = list.filter(file => /^bus\/\d+[A-Za-z]?\.json$/.test(file.name));
    const total = targets.length + Object.keys(lines).length;
    let loaded = 0;
    emit?.(`Downloading (0/${total})...`);
    const files = new Map<string, BusRouteType>(await Promise.all(targets.map(async file => {
        const [raw] = await file.download();
        emit?.(`Downloading (${++loaded}/${total})...`);
        return [file.name.slice(4, -5), JSON.parse(raw.toString()) as BusRouteType] as const;
    })));
    const nearby = new Map<string, (typeof nearbyStations)[number][]>();
    for (const station of nearbyStations) {
        const group = nearby.get(station.BusStopCode) ?? [];
        group.push(station);
        nearby.set(station.BusStopCode, group);
    }
    const map = new Map<string, StationIndexType>();
    const points = new Map<string, StopIndexType["nearby"][number]["points"]>();
    const rail = await Promise.all(Object.keys(lines).map(async line => {
        const [timetable] = await bucket.file(`train/${line}.json`).download();
        emit?.(`Downloading (${++loaded}/${total})...`);
        const schedule: TrainScheduleType = JSON.parse(timetable.toString());
        return { line, locations: schedule.locations, exits: schedule.exits ?? {} };
    }));
    for (const { line, locations, exits } of rail) {
        for (const { english: name, code } of stations.flatMap(group => group.stations)) {
            const codes = code.split(" ");
            if (!lines[line].prefixes.includes(codes[0].slice(0, 2))) continue;
            const coordinates = codes.map(id => locations[id]).find(Boolean);
            if (!map.has(name)) {
                map.set(name, { name, codes: [], lines: [], coordinates, exits: [], stops: [], stations: [] });
                points.set(name, []);
            }
            const station = map.get(name)!;
            station.codes.push(...codes);
            if (!station.lines.includes(line)) station.lines.push(line);
            for (const id of codes) {
                for (const exit of exits[id] ?? []) {
                    if (!station.exits.some(item => item.code === exit.code)) station.exits.push(exit);
                }
            }
            if (coordinates) {
                station.coordinates ??= coordinates;
                points.get(name)!.push({ code: codes[0], coordinates });
            }
        }
    }

    const indexes = new Map<string, StopIndexType | StationIndexType>();
    for (const { properties, geometry } of stops.features) {
        const { code, services } = properties;
        const index: Required<StopIndexType> = {
            ...properties, schedules: {}, coordinates: geometry.coordinates, nearby: [], routes: [], roads: [], stations: [],
        };
        for (const row of nearby.get(code) ?? []) {
            const station = map.get(row.StnName);
            if (!station) continue;
            const entry = index.nearby.find(item => item.name === station.name && item.code === row.StnCode);
            if (!entry) index.nearby.push({
                code: row.StnCode, name: station.name, exits: [row.StnExit], points: points.get(station.name)!,
            });
            else if (!entry.exits.includes(row.StnExit)) entry.exits.push(row.StnExit);
            const match = station.stops.find(item => item.code === code);
            if (!match) station.stops.push({ code, name: index.name, coordinates: index.coordinates, exits: [row.StnExit], services });
            else if (!match.exits.includes(row.StnExit)) match.exits.push(row.StnExit);
        }
        const roads = new Map<string, Set<string>>();
        const destinations = new Map<string, Set<string>>();
        for (const service of services) {
            const route = files.get(service)!;
            const seen = new Set<string>();
            const visits = route.stops.flatMap((stop, i) => {
                if (stop.BusStopCode !== code) return [];
                const direction = route.services.find(item => item.Direction === stop.Direction);
                const { WD_FirstBus, WD_LastBus, SAT_FirstBus, SAT_LastBus, SUN_FirstBus, SUN_LastBus } = stop;
                const timing = {
                    origin: direction?.OriginCode, destination: direction?.DestinationCode,
                    WD_FirstBus, WD_LastBus, SAT_FirstBus, SAT_LastBus, SUN_FirstBus, SUN_LastBus,
                };
                const streets = new Set<string>();
                const leg = [];
                for (let j = i + 1; j < route.stops.length; j++) {
                    const next = route.stops[j];
                    if (next.Direction !== stop.Direction) break;
                    leg.push(next.BusStopCode);
                    if (next.BusStopCode === code) break;
                    streets.add(next.RoadName);
                    if (next.BusStopCode === timing.destination) break;
                }
                const key = JSON.stringify([timing, leg]);
                const hidden = !leg.length || seen.has(key);
                seen.add(key);
                return [{ timing, destination: direction?.DestinationName, roads: streets, hidden }];
            });
            const boarding = visits.filter(visit => !visit.hidden);
            index.schedules[service] = visits.map(({ timing, destination, roads: streets, hidden }) => {
                if (hidden) return { ...timing, hidden };
                if (boarding.length < 2) return timing;
                if (destination && boarding.every(other => other.roads === streets || other.destination !== destination))
                    return { ...timing, label: `to ${destination}` };
                const road = [...streets].find(name => boarding.every(other => other.roads === streets || !other.roads.has(name)));
                return { ...timing, label: road && `via ${road}` };
            });
            for (const direction of new Set(route.stops.map(row => row.Direction))) {
                const path = route.stops.filter(row => row.Direction === direction);
                const start = path.findIndex(row => row.BusStopCode === code);
                if (start < 0) continue;
                index.routes.push({
                    service, direction, distance: path[start].Distance, origin: [path[0].Longitude, path[0].Latitude],
                    endpoint: start === path.length - 1 ? "end" : start === 0 ? "start" : undefined,
                });
                for (const row of path.slice(start + 1)) {
                    if (!roads.has(row.RoadName)) roads.set(row.RoadName, new Set());
                    roads.get(row.RoadName)!.add(service);
                    for (const name of row.StnName) {
                        if (!destinations.has(name)) destinations.set(name, new Set());
                        destinations.get(name)!.add(service);
                    }
                }
            }
        }
        index.roads = [...roads].sort(([a], [b]) => a.localeCompare(b))
            .map(([name, set]) => ({ name, services: [...set] }));
        for (const [name, set] of [...destinations].sort(([a], [b]) => a.localeCompare(b))) {
            const station = map.get(name);
            if (station) index.stations.push({ name, code: station.codes.join(" "), services: [...set], points: points.get(name) });
        }
        indexes.set(`stop/${code}.json`, index);
    }
    for (const station of map.values()) {
        const destinations = new Map<string, Set<string>>();
        for (const { code } of station.stops) {
            for (const destination of indexes.get(`stop/${code}.json`)!.stations) {
                if (destination.name === station.name) continue;
                if (!destinations.has(destination.name)) destinations.set(destination.name, new Set());
                for (const service of destination.services) destinations.get(destination.name)!.add(service);
            }
        }
        for (const [name, set] of [...destinations].sort(([a], [b]) => a.localeCompare(b))) {
            station.stations.push({ name, code: map.get(name)!.codes.join(" "), services: [...set].sort(compareNumeric) });
        }
        indexes.set(`station/${slugifyStation(station.name)}.json`, station);
    }

    const outputs = [...indexes];
    emit?.(`Uploading (0/${outputs.length})...`);
    for (let i = 0; i < outputs.length; i += 50) {
        await Promise.all(outputs.slice(i, i + 50).map(([name, item]) =>
            saveJson(bucket, name, item, { resumable: false })));
        emit?.(`Uploading (${Math.min(i + 50, outputs.length)}/${outputs.length})...`);
    }
}
