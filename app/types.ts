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
    code: string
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

export const lineMap: Record<string, { light: string; dark: string }> = {
    "EW": { light: "#009645", dark: "#71CE8D" },
    "CG": { light: "#009645", dark: "#71CE8D" },
    "NS": { light: "#E23716", dark: "#FC8061" },
    "NE": { light: "#8600A3", dark: "#C360C7" },
    "CC": { light: "#FA9F0D", dark: "#FCD452" },
    "DT": { light: "#0070D6", dark: "#5BB1FA" },
    "TE": { light: "#C46F26", dark: "#E49E6C" },
    "JR": { light: "#0099AA", dark: "#4ED2E4" },
    "JS": { light: "#0099AA", dark: "#4ED2E4" },
    "JE": { light: "#0099AA", dark: "#4ED2E4" },
    "JW": { light: "#0099AA", dark: "#4ED2E4" },
    "CR": { light: "#70A200", dark: "#B8D76B" },
    "CP": { light: "#70A200", dark: "#B8D76B" },
    "BP": { light: "#5F6C5D", dark: "#DCECDA" },
    "SE": { light: "#5F6C5D", dark: "#DCECDA" },
    "SW": { light: "#5F6C5D", dark: "#DCECDA" },
    "ST": { light: "#5F6C5D", dark: "#DCECDA" },
    "PE": { light: "#5F6C5D", dark: "#DCECDA" },
    "PW": { light: "#5F6C5D", dark: "#DCECDA" },
    "PT": { light: "#5F6C5D", dark: "#DCECDA" }
};

export type DatamallBusRouteType = Pick<BusStopType, "BusStopCode" | "Direction" | "Distance" | "Operator" | "StopSequence"
    | "WD_FirstBus" | "WD_LastBus" | "SAT_FirstBus" | "SAT_LastBus" | "SUN_FirstBus" | "SUN_LastBus"> & { ServiceNo: string };

export type DatamallBusStopType = Pick<BusStopType, "BusStopCode" | "Latitude" | "Longitude" | "RoadName"> & { Description: string };

export type DatamallBusServiceType = Omit<BusServiceType, "OriginName" | "DestinationName">;

export type OpenStreetMapType =
    | { type: "node"; id: number; lon: number; lat: number; tags?: Record<string, string> }
    | { type: "way"; id: number; nodes: number[]; tags?: Record<string, string> }
    | { type: "relation"; id: number; members: { type: string; ref: number; role?: string }[]; tags?: Record<string, string> };

export const parkConnectorMap: Record<string, { light: string; dark: string }> = {
    "Round Island Route": { light: "#E07172", dark: "#CD2E2E" },
    "Eastern Corridor": { light: "#C060A4", dark: "#860B76" },
    "Central Corridor": { light: "#4DC3FB", dark: "#0088D5" },
    "Rail Corridor": { light: "#C5C5C5", dark: "#454545" },
    "Coast to Coast Central Trail": { light: "#AF8655", dark: "#653F0C" },
    "Coast to Coast Southern Trail": { light: "#AF8655", dark: "#653F0C" },
    "Coast to Coast Northern Trail": { light: "#AF8655", dark: "#653F0C" },
    "Eastern Coastal Loop": { light: "#4EBABB", dark: "#007E7A" },
    "Central Urban Loop": { light: "#ED4DA0", dark: "#C30068" },
    "North Eastern Riverine Loop": { light: "#BD76C9", dark: "#8037A1" },
    "Northern Explorer Loop": { light: "#00B5AC", dark: "#007769" },
    "Western Adventure Loop": { light: "#6870B6", dark: "#162784" },
    "Southern Ridges Loop": { light: "#80C27A", dark: "#36892F" },
    "Bukit Timah - Rochor Green Corridor": { light: "#E96075", dark: "#D60035" }
};

export type PCTrack = {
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
