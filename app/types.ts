import type { FeatureCollection, Point, Position } from "geojson";

// Theme
export type ThemeColorsType = { light: string; dark: string };

// Bus arrival
export type BusArrivalType = {
    "odata.metadata": string;
    BusStopCode: string;
    Services: Array<{
        ServiceNo: string;
        Operator: string;
    } & Record<"NextBus" | "NextBus2" | "NextBus3", {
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

// Bus route & stop
export type BusDatamallType = {
    stop: {
        BusStopCode: string;
        Latitude: number;
        Longitude: number;
        RoadName: string;
        Description: string;
    };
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

export type BusStopType = Omit<BusDatamallType["stop"], "Description">
    & Omit<BusDatamallType["route"], "ServiceNo">
    & {
        AltSvcNo: number[];
        AltSvcSuffix: string[];
        BusStopName: string;
        ServiceNo: number;
        ServiceSuffix: string;
        StnCode: string[];
        StnExit: string[];
        StnName: string[];
    };

export type BusServiceType = BusDatamallType["service"] & {
    OriginName: string;
    DestinationName: string;
};

export type BusRouteType = {
    services: BusServiceType[];
    stops: BusStopType[];
};

export type BusGeoJsonType = FeatureCollection<Point, {
    code: string;
    name: string;
    road: string;
    services: string[];
}>;

export type StopIndexType = {
    schedules?: Record<string, (Pick<BusStopType, `${"WD" | "SAT" | "SUN"}_${"First" | "Last"}Bus`> & { origin?: string; destination?: string; label?: string; hidden?: boolean })[]>;
    code: string;
    name: string;
    road: string;
    coordinates: Position;
    services: string[];
    nearby: { code: string; name: string; exits: string[]; points: { code: string; coordinates: Position }[] }[];
    routes: { service: string; direction: number; distance: number; origin: Position; endpoint?: "start" | "end" }[];
    roads: { name: string; services: string[] }[];
    stations: { code: string; name: string; services: string[]; points?: StopIndexType["nearby"][number]["points"] }[];
};

export type StationIndexType = {
    exits: { code: string; coordinates: Position }[];
    codes: string[];
    name: string;
    coordinates?: Position;
    lines: string[];
    stops: { code: string; name: string; coordinates: Position; exits: string[]; services: string[] }[];
    stations: { code: string; name: string; services: string[] }[];
};

// Train line & station
export type TrainStationType = {
    english: string;
    chinese: string;
    malay?: string;
    tamil: string;
    code: string;
};

export type TrainCrowdType = {
    Station: string;
    StartTime: string;
    EndTime: string;
    CrowdLevel: "l" | "m" | "h" | "NA";
};

export type TrainTripType = {
    id: string;
    destination: string;
    service: string;
    stops: [code: string, arrival: number, departure: number, platform: string][];
};

export type TrainTimingType = {
    code: string;
    day: number;
    platform: string;
    destination: string;
    first: number;
    last: number;
    trains: { arrival: number; departure: number }[];
};

export type TrainScheduleType = {
    timings?: Record<string, {
        platform: string;
        destination: string;
        via?: string;
        WD?: [string, string];
        SAT?: [string, string];
        SUN?: [string, string];
    }[]>;
    calendar: Record<string, { start: string; end: string; days: boolean[]; exceptions: Record<string, boolean> }>;
    locations: Record<string, Position>;
    exits?: Record<string, { code: string; coordinates: Position }[]>;
    patterns: [destination: string, offsets: TrainTripType["stops"]][];
    runs: [id: string, service: string, pattern: number, start: number][];
};

// Passenger volume
export type ODVolumeType = {
    p: string;
    o: string;
    d: string;
    wd: number[];
    we: number[];
};

export type VolumeMapType = Record<string, Record<string, Pick<ODVolumeType, "wd" | "we">>>;

// Park connectors
export type PCTrackType = {
    id: string;
    title: string;
    video_id: string;
    published_at: string;
    routes: {
        names: string[];
        sections: {
            bound: string;
            start: number;
            end: number;
            names: string[];
        }[];
    };
    direction: Array<{
        bound: string;
        next?: {
            id: string;
            bound: string;
            time: number;
        };
        tracks: {
            time: number;
            coordinate: [number, number];
        }[];
    } & Record<"start" | "end", {
        road: string;
        pc: string;
        time: number;
    }>>;
    labels: {
        time: number;
        text: string;
        link: {
            id: string;
            time: number;
        } | null;
    }[];
};

// YouTube Video
export type VideoType = {
    channelTitle: string;
    videoId: string;
    position: number;
    publishedAt: string;
    title: string;
    description?: string;
};

export type YouTubeType = {
    snippet: Pick<VideoType, "position" | "publishedAt" | "title"> & {
        videoOwnerChannelTitle?: string;
        resourceId: { videoId: string };
    };
};

export type HyperlapseType = VideoType & {
    Direction: number;
    ServiceNo: string;
};

export type TimecodeType = {
    code: string;
    time: number[];
};

export type StatusType = "previous" | "current" | "next" | "later";

// OpenStreetMap
export type OpenStreetMapType = {
    id: number;
    tags?: Record<string, string>;
} & (
    | { type: "node"; lon: number; lat: number }
    | { type: "way"; nodes: number[] }
    | { type: "relation"; members: { type: string; ref: number; role?: string }[] }
);
