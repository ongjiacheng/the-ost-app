import type { FeatureCollection, Point, Position } from "geojson";
import type { CallRef } from "../transport";

export type BusArrival = {
    "odata.metadata": string;
    BusStopCode: string;
    Services: Array<{ ServiceNo: string; Operator: string; } & Record<"NextBus" | "NextBus2" | "NextBus3", {
        OriginCode: string;
        DestinationCode: string;
        EstimatedArrival: string;
        Monitored: number;
        Latitude: string;
        Longitude: string;
        VisitNumber: string;
        Load: string;
        Feature: string;
        Type: string;
    }>>;
};

export type BusDatamall = {
    stop: { BusStopCode: string; Latitude: number; Longitude: number; RoadName: string; Description: string; };
    route: {
        BusStopCode: string;
        ServiceNo: string;
        Direction: number;
        Distance: number;
        Operator: string;
        StopSequence: number;
        WD_FirstBus: string;
        WD_LastBus: string;
        SAT_FirstBus: string;
        SAT_LastBus: string;
        SUN_FirstBus: string;
        SUN_LastBus: string;
    };
    service: {
        AM_Offpeak_Freq: string;
        AM_Peak_Freq: string;
        Category: string;
        DestinationCode: string;
        Direction: number;
        LoopDesc: string;
        Operator: string;
        OriginCode: string;
        PM_Offpeak_Freq: string;
        PM_Peak_Freq: string;
        ServiceNo: string;
    };
};

export type BusStop = Omit<BusDatamall["stop"], "Description">
    & Omit<BusDatamall["route"], "ServiceNo">
    & {
        AltSvcNo: number[]; AltSvcSuffix: string[]; BusStopName: string; ServiceNo: number;
        ServiceSuffix: string; StnCode: string[]; StnExit: string[]; StnName: string[];
    };

export type BusService = BusDatamall["service"] & { OriginName: string; DestinationName: string; };

export type BusRoute = { services: BusService[]; stops: BusStop[]; };

export type BusGeoJson = FeatureCollection<Point, { code: string; name: string; road: string; services: string[]; }>;

export type StopIndex = {
    schedules?: Record<string, (Pick<BusStop, `${"WD" | "SAT" | "SUN"}_${"First" | "Last"}Bus`>
        & { origin?: string; destination?: string; label?: string; hidden?: boolean })[]>;
    code: string;
    name: string;
    road: string;
    coordinates: Position;
    services: string[];
    nearby: { code: string; name: string; exits: string[]; points: { code: string; coordinates: Position }[] }[];
    routes: { service: string; direction: number; distance: number; origin: Position; endpoint?: "start" | "end" }[];
    roads: { name: string; services: string[] }[];
    stations: { code: string; name: string; services: string[]; points?: StopIndex["nearby"][number]["points"] }[];
};

export type BusCall = BusStop & CallRef & { visit: number; repeated: boolean; time?: number };
export type BusPosition = { eta: number; lng: number; lat: number; type: string; load: string; code: string; name: string };
