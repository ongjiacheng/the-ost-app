import nearbyStations from "../../assets/nearby_stations.json";
import { busCode } from "../../lib/bus/catalog";
import { expandRoadName } from "../../lib/format";
import { fetchDatamallPaginated } from "../datamall.server";
import { saveJson, type Bucket } from "../storage.server";
import type { BusDatamall, BusGeoJson, BusRoute, BusStop } from "../../lib/bus/types";

export async function buildBusServices(bucket: Bucket, emit?: (message: string) => void) {
    let loaded = 0;
    emit?.("Downloading (0/3)...");
    const track = <T,>(promise: Promise<T>) => promise.then(result => { emit?.(`Downloading (${++loaded}/3)...`); return result; });
    const [routes, stops, services] = await Promise.all([
        track(fetchDatamallPaginated<BusDatamall["route"]>(process.env.DATAMALL_BUS_ROUTES_URL!)),
        track(fetchDatamallPaginated<BusDatamall["stop"]>(process.env.DATAMALL_BUS_STOPS_URL!)),
        track(fetchDatamallPaginated<BusDatamall["service"]>(process.env.DATAMALL_BUS_SERVICES_URL!)),
    ]);
    const lookup = new Map(stops.map(stop => [stop.BusStopCode, stop]));
    const files = new Map<string, BusRoute>();
    for (const service of services) {
        if (!busCode.test(service.ServiceNo)) continue;
        if (!service.OriginCode && !service.DestinationCode &&
            !routes.some(route => route.ServiceNo === service.ServiceNo && route.Direction === service.Direction)) continue;
        const file = files.get(service.ServiceNo) ?? { services: [], stops: [] };
        file.services.push({
            ...service, OriginName: lookup.get(service.OriginCode)!.Description, DestinationName: lookup.get(service.DestinationCode)!.Description,
        });
        files.set(service.ServiceNo, file);
    }
    const links = new Map<string, (typeof nearbyStations)[number][]>();
    for (const station of nearbyStations) {
        (links.get(station.BusStopCode) ?? links.set(station.BusStopCode, []).get(station.BusStopCode)!).push(station);
    }
    const entries = new Map<string, { name: string; stop: BusStop }>(), alts = new Map<string, Map<string, [number, string]>>();
    for (const route of routes) {
        const [, no, suffix] = busCode.exec(route.ServiceNo) ?? [];
        if (!no) continue;
        const number = Number(no), nearby = links.get(route.BusStopCode) ?? [], stop = lookup.get(route.BusStopCode)!;
        entries.set(`${route.ServiceNo}|${route.Direction}|${route.StopSequence}`, {
            name: route.ServiceNo,
            stop: {
                AltSvcNo: [], AltSvcSuffix: [], BusStopCode: route.BusStopCode, BusStopName: stop.Description, Direction: route.Direction,
                Distance: route.Distance, Latitude: stop.Latitude, Longitude: stop.Longitude, Operator: route.Operator,
                RoadName: expandRoadName(stop.RoadName), SAT_FirstBus: route.SAT_FirstBus, SAT_LastBus: route.SAT_LastBus, ServiceNo: number,
                ServiceSuffix: suffix, StnCode: nearby.map(item => item.StnCode), StnExit: nearby.map(item => item.StnExit),
                StnName: nearby.map(item => item.StnName), StopSequence: route.StopSequence, SUN_FirstBus: route.SUN_FirstBus,
                SUN_LastBus: route.SUN_LastBus, WD_FirstBus: route.WD_FirstBus, WD_LastBus: route.WD_LastBus,
            },
        });
        (alts.get(route.BusStopCode) ?? alts.set(route.BusStopCode, new Map()).get(route.BusStopCode)!).set(route.ServiceNo, [number, suffix]);
    }
    const sorted = new Map([...alts].map(([code, map]) => [code, [...map.values()].sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1]))]));
    for (const { name, stop: row } of [...entries.values()]
        .sort((a, b) => a.stop.Direction - b.stop.Direction || a.stop.StopSequence - b.stop.StopSequence)) {
        const alt = sorted.get(row.BusStopCode)!;
        row.AltSvcNo = alt.map(item => item[0]);
        row.AltSvcSuffix = alt.map(item => item[1]);
        files.get(name)!.stops.push(row);
    }
    for (const file of files.values()) file.services.sort((a, b) => a.Direction - b.Direction);
    const geojson: BusGeoJson = {
        type: "FeatureCollection",
        features: stops.map(stop => ({
            type: "Feature", id: stop.BusStopCode,
            properties: {
                code: stop.BusStopCode, name: stop.Description, road: stop.RoadName,
                services: sorted.get(stop.BusStopCode)?.map(([no, suffix]) => `${no}${suffix}`) ?? [],
            },
            geometry: { type: "Point", coordinates: [stop.Longitude, stop.Latitude] },
        })),
    };
    const uploads = [...files.entries()].map(([name, data]) => [`bus/${name}.json`, data] as const), total = uploads.length + 2;
    emit?.(`Uploading (0/${total})...`);
    await Promise.all([
        saveJson(bucket, "bus.geojson", geojson, { resumable: false }),
        saveJson(bucket, "bus/services.json", Object.fromEntries([...files].map(([name, { services: list }]) => [name, list])), { resumable: false }),
    ]);
    emit?.(`Uploading (2/${total})...`);
    for (let i = 0; i < uploads.length; i += 50) {
        await Promise.all(uploads.slice(i, i + 50).map(([name, data]) => saveJson(bucket, name, data, { resumable: false })));
        emit?.(`Uploading (${Math.min(i + 50, uploads.length) + 2}/${total})...`);
    }
}
