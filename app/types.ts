export type BusArrivalType = {
    "odata.metadata": string,
    BusStopCode: string,
    Services: {
        ServiceNo: string,
        Operator: string,
        NextBus: {
            OriginCode: string,
            DestinationCode: string,
            EstimatedArrival: string,
            Monitored: number,
            Latitude: string,
            Longitude: string,
            VisitNumber: string,
            Load: string,
            Feature: string,
            Type: string
        },
        NextBus2: BusArrivalType["Services"][number]["NextBus"],
        NextBus3: BusArrivalType["Services"][number]["NextBus"]
    }[]
};

export type BusRouteType = {
    services: BusServiceType[],
    stops: BusStopType[]
};

export type BusStopType = {
    AltSvcNo: number[],
    AltSvcSuffix: string[],
    BusStopCode: string,
    BusStopName: string,
    Direction: number,
    Distance: number,
    Latitude: number,
    Longitude: number,
    Operator: string,
    RoadName: string,
    SAT_FirstBus: string,
    SAT_LastBus: string,
    SUN_FirstBus: string,
    SUN_LastBus: string,
    ServiceNo: number,
    ServiceSuffix: string,
    StnCode: string[],
    StnExit: string[],
    StnName: string[],
    StopSequence: number,
    WD_FirstBus: string,
    WD_LastBus: string
}

export type BusServiceType = {
    AM_Offpeak_Freq: string,
    AM_Peak_Freq: string,
    Category: string,
    DestinationCode: string,
    DestinationName: string,
    Direction: number,
    LoopDesc: string,
    Operator: string,
    OriginCode: string,
    OriginName: string,
    PM_Offpeak_Freq: string,
    PM_Peak_Freq: string,
    ServiceNo: string
};

export type BusVolumeType = {
    p: string,
    o: string,
    d: string,
    wd: number[],
    we: number[]
}

export type YouTubeType = {
    snippet: {
        videoOwnerChannelTitle?: string,
        position: number,
        publishedAt: string,
        title: string,
        resourceId: { videoId: string }
    }
};

export type VideoType = {
    channelTitle: string,
    position: number,
    publishedAt: string,
    title: string,
    videoId: string,
    description?: string
};

export type HyperlapseType = VideoType & {
    Direction: number,
    ServiceNo: string
};

export type TimecodeType = {
    code: string,
    time: number[]
};

export type StatusType = "previous" | "current" | "next" | "later";

export type TrainScheduleType = {
    a: string,
    d: string,
    s: string,
    t: string
}

export type TrainStationType = {
    english: string,
    chinese: string,
    malay?: string,
    tamil: string,
    code: string,
    url: string
}

export const categoryMap: Record<string, string> = {
    "CITY_LINK": "City Direct",
    "EXPRESS": "Express",
    "FEEDER": "Feeder",
    "INDUSTRIAL": "Industrial",
    "TRUNK": "Trunk"
};

export const occupancyMap: Record<string, string> = {
    "SEA": "Low",
    "SDA": "Medium",
    "LSD": "High"
};

export const operatorMap: Record<string, { name: string, light: string, dark: string }> = {
    "SBST": { name: "SBS Transit", light: "#792585", dark: "#B669B2" },
    "SMRT": { name: "SMRT Buses", light: "#CB2C21", dark: "#E06F69" },
    "TTS": { name: "Tower Transit", light: "#429450", dark: "#87CC93" },
    "GAS": { name: "Go-Ahead", light: "#EBBB44", dark: "#F5EB80" }
};

export const typeMap: Record<string, string> = {
    "SD": "Single",
    "DD": "Double",
    "BD": "Bendy"
};

export type volumeMap = Record<string, Record<string, { wd: number[]; we: number[] }>>;

export const lineMap: Record<string, string> = Object.fromEntries([
    ["EW CG", "#009645", "#71CE8D"],
    ["NS", "#E23716", "#FC8061"],
    ["NE", "#8600A3", "#C360C7"],
    ["CC", "#FA9F0D", "#FCD452"],
    ["DT", "#0070D6", "#5BB1FA"],
    ["TE", "#C46F26", "#E49E6C"],
    ["JR JS JE JW", "#0099AA", "#4ED2E4"],
    ["CR CP", "#70A200", "#B8D76B"],
    ["BP SE SW ST PE PW PT", "#5F6C5D", "#DCECDA"]
].flatMap(([codes, light, dark]) => codes.split(" ").map(code => [code, `light-dark(${light}, ${dark})`])));

export type DatamallBusRouteType = Pick<BusStopType, "BusStopCode" | "Direction" | "Distance" | "Operator" | "StopSequence"
    | "WD_FirstBus" | "WD_LastBus" | "SAT_FirstBus" | "SAT_LastBus" | "SUN_FirstBus" | "SUN_LastBus"> & { ServiceNo: string };

export type DatamallBusStopType = Pick<BusStopType, "BusStopCode" | "Latitude" | "Longitude" | "RoadName"> & { Description: string };

export type DatamallBusServiceType = Omit<BusServiceType, "OriginName" | "DestinationName">;

export type OpenStreetMapType =
    | { type: "node"; id: number; lon: number; lat: number }
    | { type: "way"; id: number; nodes: number[] }
    | { type: "relation"; id: number; members: { type: string; ref: number }[]; tags?: Record<string, string> };

export const parkConnectorMap: Record<string, { light: string; dark: string }> = {
    "Round Island Route": { light: "#CD2E2E", dark: "#E07172" },
    "Eastern Corridor": { light: "#860B76", dark: "#C060A4" },
    "Central Corridor": { light: "#0088D5", dark: "#4DC3FB" },
    "Rail Corridor": { light: "#454545", dark: "#C5C5C5" },
    "Coast to Coast Central Trail": { light: "#653F0C", dark: "#AF8655" },
    "Coast to Coast Southern Trail": { light: "#653F0C", dark: "#AF8655" },
    "Coast to Coast Northern Trail": { light: "#653F0C", dark: "#AF8655" },
    "Eastern Coastal Loop": { light: "#007E7A", dark: "#4EBABB" },
    "Central Urban Loop": { light: "#C30068", dark: "#ED4DA0" },
    "North Eastern Riverine Loop": { light: "#8037A1", dark: "#BD76C9" },
    "Northern Explorer Loop": { light: "#007769", dark: "#00B5AC" },
    "Western Adventure Loop": { light: "#162784", dark: "#6870B6" },
    "Southern Ridges Loop": { light: "#36892F", dark: "#80C27A" },
    "Bukit Timah - Rochor Green Corridor": { light: "#D60035", dark: "#E96075" }
};

export type PCTrack = {
    id: string;
    title: string;
    video_id: string;
    routes: {
        names: string[];
        sections: {
            bound: string;
            start: number;
            end: number;
            names: string[];
        }[];
    };
    direction: {
        bound: string;
        start: {
            road: string;
            pc: string;
            time: number;
        };
        end: {
            road: string;
            pc: string;
            time: number;
        };
        next?: {
            id: string;
            bound: string;
            time: number;
        };
        tracks: {
            time: number;
            coordinate: [number, number];
        }[];
    }[];
    labels: {
        time: number;
        text: string;
        link: {
            id: string;
            time: number;
        } | null;
    }[];
};
