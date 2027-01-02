import type { Position } from "geojson";

export type StationIndex = {
    exits: { code: string; coordinates: Position }[];
    codes: string[];
    name: string;
    coordinates?: Position;
    lines: string[];
    stops: { code: string; name: string; coordinates: Position; exits: string[]; services: string[] }[];
    stations: { code: string; name: string; services: string[] }[];
};

export type TrainStation = { english: string; chinese: string; malay?: string; tamil: string; code: string; };

export type TrainCrowd = { Station: string; StartTime: string; EndTime: string; CrowdLevel: "l" | "m" | "h" | "NA"; };

export type TrainTrip = {
    id: string; destination: string; service: string;
    stops: [code: string, arrival: number, departure: number, platform: string][];
};

export type TrainRun = [
    start: number, run: number, arrived?: number | null,
    prev?: [trip: number, run: number] | null, next?: [trip: number, run: number] | null,
    id?: string, date?: string,
];

export type TrainAlert = {
    id: string;
    lines: string[];
    stops: string[];
    effect: string;
    cause?: string;
    text: string;
    start?: number;
    end?: number;
};

export type TrainStopUpdate = {
    arrival?: number;
    departure?: number;
    arrivalTime?: number;
    departureTime?: number;
    skipped?: boolean;
};

export type TrainTripUpdate = {
    date?: string;
    canceled?: boolean;
    stops: Record<string, TrainStopUpdate>;
};

export type TrainRealtime = {
    timestamp: number;
    alerts: TrainAlert[];
    updates: Record<string, TrainTripUpdate>;
};

export type TrainPattern = {
    lineCode: string; name: string; stops: TrainTrip["stops"]; runs: TrainRun[];
};

export type TrainTiming = {
    code: string;
    day: number;
    platform: string;
    destination: string;
    terminating?: boolean;
    hidden?: boolean;
    first: number;
    last: number;
    trains: { arrival: number; departure: number; trip: number; run: number; delay?: number }[];
};

export type TrainSchedule = {
    timings?: Record<string, {
        platform: string; destination: string; via?: string; terminating?: boolean;
        WD?: [string, string]; SAT?: [string, string]; SUN?: [string, string];
    }[]>;
    calendar: Record<string, { start: string; end: string; days: boolean[]; exceptions: Record<string, boolean> }>;
    locations: Record<string, Position>;
    exits?: Record<string, { code: string; coordinates: Position }[]>;
    patterns: [destination: string, offsets: TrainTrip["stops"]][];
    runs: [id: string, service: string, pattern: number, start: number, next?: number][];
};
