import protobuf from "protobufjs";
import { compareNumeric } from "../lib/format";
import { trainLines } from "../lib/train/catalog";
import { fetchDatamall } from "./datamall.server";
import type { BusArrival } from "../lib/bus/types";
import type { TrainAlert, TrainCrowd, TrainRealtime, TrainStopUpdate, TrainTripUpdate } from "../lib/train/types";

const schema = `
syntax = "proto2";
package gtfs;
message FeedMessage { required FeedHeader header = 1; repeated FeedEntity entity = 2; }
message FeedHeader { required string gtfs_realtime_version = 1; optional uint32 incrementality = 2; optional uint64 timestamp = 3; }
message FeedEntity { required string id = 1; optional bool is_deleted = 2; optional TripUpdate trip_update = 3; optional Alert alert = 5; }
message TripUpdate { required TripDescriptor trip = 1; repeated StopTimeUpdate stop_time_update = 2; optional uint64 timestamp = 4; }
message StopTimeEvent { optional int32 delay = 1; optional int64 time = 2; }
message StopTimeUpdate {
  optional uint32 stop_sequence = 1; optional string stop_id = 4;
  optional StopTimeEvent arrival = 2; optional StopTimeEvent departure = 3;
  optional ScheduleRelationship schedule_relationship = 5;
  enum ScheduleRelationship { SCHEDULED = 0; SKIPPED = 1; NO_DATA = 2; UNSCHEDULED = 3; }
}
message TripDescriptor {
  optional string trip_id = 1; optional string route_id = 5; optional uint32 direction_id = 6;
  optional string start_time = 2; optional string start_date = 3;
  optional ScheduleRelationship schedule_relationship = 4;
  enum ScheduleRelationship { SCHEDULED = 0; ADDED = 1; UNSCHEDULED = 2; CANCELED = 3; REPLACEMENT = 5; DUPLICATED = 6; DELETED = 7; }
}
message Alert {
  repeated TimeRange active_period = 1; repeated EntitySelector informed_entity = 5;
  optional Cause cause = 6; optional Effect effect = 7;
  optional TranslatedString header_text = 10; optional TranslatedString description_text = 11;
  enum Cause {
    UNKNOWN_CAUSE = 1; OTHER_CAUSE = 2; TECHNICAL_PROBLEM = 3; STRIKE = 4; DEMONSTRATION = 5; ACCIDENT = 6;
    HOLIDAY = 7; WEATHER = 8; MAINTENANCE = 9; CONSTRUCTION = 10; POLICE_ACTIVITY = 11; MEDICAL_EMERGENCY = 12;
  }
  enum Effect {
    NO_SERVICE = 1; REDUCED_SERVICE = 2; SIGNIFICANT_DELAYS = 3; DETOUR = 4; ADDITIONAL_SERVICE = 5;
    MODIFIED_SERVICE = 6; OTHER_EFFECT = 7; UNKNOWN_EFFECT = 8; STOP_MOVED = 9; NO_EFFECT = 10; ACCESSIBILITY_ISSUE = 11;
  }
}
message TimeRange { optional uint64 start = 1; optional uint64 end = 2; }
message EntitySelector { optional string route_id = 2; optional TripDescriptor trip = 4; optional string stop_id = 5; }
message TranslatedString { repeated Translation translation = 1; message Translation { required string text = 1; optional string language = 2; } }
`;
const decoder = protobuf.parse(schema).root.lookupType("gtfs.FeedMessage");

type RawFeed = {
    header?: { timestamp?: string };
    entity?: {
        id: string;
        tripUpdate?: {
            trip?: { tripId?: string; startDate?: string; scheduleRelationship?: string };
            stopTimeUpdate?: {
                stopId?: string; scheduleRelationship?: string;
                arrival?: { delay?: number; time?: string }; departure?: { delay?: number; time?: string };
            }[];
        };
        alert?: {
            activePeriod?: { start?: string; end?: string }[];
            informedEntity?: { routeId?: string; stopId?: string }[];
            cause?: string; effect?: string;
            headerText?: { translation?: { text?: string }[] };
            descriptionText?: { translation?: { text?: string }[] };
        };
    }[];
};

export async function fetchBusArrivals(code: string, service?: string | null): Promise<BusArrival> {
    const params = new URLSearchParams({ BusStopCode: code });
    if (service) params.set("ServiceNo", service);
    const response = await fetchDatamall(`https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival?${params}`);
    if (!response.ok) throw new Response("Failed to fetch bus arrivals", { status: 502 });
    const arrival: BusArrival = await response.json();
    arrival.Services.sort((a, b) => compareNumeric(a.ServiceNo, b.ServiceNo));
    return arrival;
}

let next = 0;

export async function fetchTrainCrowd(lines: string[]) {
    if (!lines.length || lines.some(line => !Object.hasOwn(trainLines, line))) throw new Response("Invalid train line", { status: 400 });
    const now = Date.now();
    const readings = await Promise.all([...new Set(lines.flatMap(line => trainLines[line].crowd))].map(line => {
        const delay = Math.max(0, next - now);
        next = now + delay + 500;
        return new Promise(resolve => setTimeout(resolve, delay))
            .then(() => fetchDatamall(
                `https://datamall2.mytransport.sg/ltaodataservice/PCDRealTime?TrainLine=${line}`, { signal: AbortSignal.timeout(6000) }
            ))
            .then(async response => {
                if (!response.ok) return [];
                const data = await response.json();
                return Array.isArray(data?.value) ? data.value as TrainCrowd[] : [];
            })
            .catch(() => []);
    }));

    const crowd: Record<string, TrainCrowd> = {};
    for (const row of readings.flat()) {
        if (row && ["l", "m", "h"].includes(row.CrowdLevel) && Date.parse(row.StartTime) <= now &&
            Date.parse(row.EndTime) > Date.parse(crowd[row.Station]?.EndTime ?? row.StartTime)) crowd[row.Station] = row;
    }
    return Response.json(crowd, { headers: { "Cache-Control": "no-cache" } });
}

async function fetchProto(url: string): Promise<RawFeed | null> {
    const response = await fetchDatamall(url, { signal: AbortSignal.timeout(6000) });
    if (!response.ok) return null;
    const link = (await response.json())?.value?.[0]?.link;
    if (!link) return null;
    const file = await fetch(link, { signal: AbortSignal.timeout(6000) });
    if (!file.ok) return null;
    return decoder.toObject(decoder.decode(new Uint8Array(await file.arrayBuffer())), { enums: String, longs: String }) as RawFeed;
}

let cached: { data: TrainRealtime; expires: number } | null = null;
let pending: Promise<TrainRealtime> | null = null;

async function loadRealtime(): Promise<TrainRealtime> {
    const now = Date.now();
    if (cached && cached.expires > now) return cached.data;
    if (pending) return pending;
    pending = Promise.all([
        fetchProto("https://datamall2.mytransport.sg/ltaodataservice/GTFSRealtimeTrainTripUpdates").catch(() => null),
        fetchProto("https://datamall2.mytransport.sg/ltaodataservice/GTFSRealTimeTrainServiceAlerts").catch(() => null),
    ]).then(([trips, alerts]) => {
        const updates: Record<string, TrainTripUpdate> = {};
        for (const item of trips?.entity ?? []) {
            const entry = item.tripUpdate, id = entry?.trip?.tripId;
            if (!id) continue;
            const stops: Record<string, TrainStopUpdate> = {};
            for (const row of entry.stopTimeUpdate ?? []) {
                if (!row.stopId) continue;
                const stop: TrainStopUpdate = {};
                if (row.scheduleRelationship === "SKIPPED") stop.skipped = true;
                if (row.arrival?.delay != null) stop.arrival = row.arrival.delay;
                if (row.departure?.delay != null) stop.departure = row.departure.delay;
                if (row.arrival?.time) stop.arrivalTime = Number(row.arrival.time);
                if (row.departure?.time) stop.departureTime = Number(row.departure.time);
                stops[row.stopId] = stop;
            }
            updates[id] = {
                ...(entry.trip?.startDate && { date: entry.trip.startDate }),
                ...(entry.trip?.scheduleRelationship === "CANCELED" && { canceled: true }),
                stops,
            };
        }
        const list: TrainAlert[] = [];
        for (const item of alerts?.entity ?? []) {
            const alert = item.alert;
            if (!alert) continue;
            const lines = new Set<string>(), stops = new Set<string>();
            for (const entity of alert.informedEntity ?? []) {
                const line = entity.routeId?.split("_")[0];
                if (line && Object.hasOwn(trainLines, line)) lines.add(line);
                if (entity.stopId) {
                    stops.add(entity.stopId);
                    const prefix = entity.stopId.slice(0, 2);
                    const match = Object.keys(trainLines).find(key => trainLines[key].prefixes.includes(prefix));
                    if (match) lines.add(match);
                }
            }
            const text = (alert.descriptionText?.translation?.[0]?.text ?? alert.headerText?.translation?.[0]?.text ?? "").trim();
            const period = alert.activePeriod?.[0];
            list.push({
                id: item.id, lines: [...lines], stops: [...stops], effect: alert.effect ?? "UNKNOWN_EFFECT",
                ...(alert.cause && { cause: alert.cause }), text,
                ...(period?.start && { start: Number(period.start) }), ...(period?.end && { end: Number(period.end) }),
            });
        }
        const data: TrainRealtime = {
            timestamp: Math.max(Number(trips?.header?.timestamp ?? 0), Number(alerts?.header?.timestamp ?? 0)),
            alerts: list, updates,
        };
        cached = { data, expires: Date.now() + 30_000 };
        return data;
    }).finally(() => { pending = null; });
    return pending;
}

export async function fetchTrainRealtime(lines: string[]) {
    if (lines.some(line => !Object.hasOwn(trainLines, line))) throw new Response("Invalid train line", { status: 400 });
    const data = await loadRealtime().catch((): TrainRealtime => ({ timestamp: 0, alerts: [], updates: {} }));
    if (!lines.length) return Response.json(data, { headers: { "Cache-Control": "no-cache" } });
    const allowed = new Set(lines);
    return Response.json({
        timestamp: data.timestamp,
        alerts: data.alerts.filter(alert => alert.lines.some(line => allowed.has(line))),
        updates: Object.fromEntries(Object.entries(data.updates).filter(([id]) => allowed.has(id.split("_")[0]))),
    }, { headers: { "Cache-Control": "no-cache" } });
}
