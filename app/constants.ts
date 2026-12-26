import type { ThemeColorsType } from "./types";

export const busStopColor = "#A1D242";
export const busStopChip = { width: 64, flexShrink: 0, borderRadius: 1, fontWeight: 700, bgcolor: busStopColor, color: "#222" };
export const stationChip = { width: 72, flexShrink: 0, borderRadius: 1, fontWeight: 700 };
export const busStopPopupStyle = `display:inline-block;width:${busStopChip.width}px;text-align:center;border-radius:4px;line-height:24px;margin-right:4px;background:${busStopColor};color:#222`;
export const storageUrl = "https://storage.googleapis.com/the-ost-app";

export const holidays = [
    "2026-12-25",
    "2027-01-01", "2027-02-06", "2027-02-07", "2027-02-08", "2027-03-10", "2027-03-26",
    "2027-05-01", "2027-05-17", "2027-05-20", "2027-08-09", "2027-10-28", "2027-12-25"
]

export const occupancyMap: Record<string, string> = {
    "SEA": "Low",
    "SDA": "Medium",
    "LSD": "High"
};

export const operatorMap: Record<string, ThemeColorsType & { name: string }> = {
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

export const pcMap: Record<string, ThemeColorsType> = {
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

export const lines: Record<string, string> = {
    EWL: "EW",
    NSL: "NS",
    NEL: "NE",
    CCL: "CC",
    DTL: "DT",
    TEL: "TE",
    BPLRT: "BP",
    SKLRT: "ST",
    PGLRT: "PT"
};

export const crowdLines: Record<string, string[]> = {
    EWL: ["EWL", "CGL"],
    NSL: ["NSL"],
    NEL: ["NEL"],
    CCL: ["CCL", "CEL"],
    DTL: ["DTL"],
    TEL: ["TEL"],
    BPLRT: ["BPL"],
    SKLRT: ["SLRT"],
    PGLRT: ["PLRT"]
};

export const stationLines: Record<string, string> = {
    EW: "EWL",
    CG: "EWL",
    NS: "NSL",
    NE: "NEL",
    CC: "CCL",
    DT: "DTL",
    TE: "TEL",
    BP: "BPLRT",
    ST: "SKLRT",
    SE: "SKLRT",
    SW: "SKLRT",
    PT: "PGLRT",
    PE: "PGLRT",
    PW: "PGLRT"
};

export const terminus: Record<string, string[]> = {
    EWL: ["Pasir Ris", "Tuas Link", "Joo Koon", "Tanah Merah", "Changi Airport"],
    NSL: ["Jurong East", "Marina South Pier"],
    NEL: ["HarbourFront", "Punggol Coast"],
    CCL: ["Clockwise", "Anticlockwise", "Dhoby Ghaut", "Stadium", "Prince Edward Road"],
    DTL: ["Bukit Panjang", "Sungei Bedok"],
    TEL: ["Woodlands North", "Sungei Bedok"],
    BPLRT: ["Choa Chu Kang", "Choa Chu Kang Service A", "Choa Chu Kang Service B"],
    SKLRT: ["Sengkang", "SengKang East Loop (Inner)", "SengKang East Loop (Outer)", "SengKang West Loop (Inner)", "SengKang West Loop (Outer)"],
    PGLRT: ["Punggol", "Punggol East Loop (Inner)", "Punggol East Loop (Outer)", "Punggol West Loop (Inner)", "Punggol West Loop (Outer)"]
};

export const lineMap: Record<string, ThemeColorsType> = {
    JR: { light: "#0099AA", dark: "#4ED2E4" },
    JS: { light: "#0099AA", dark: "#4ED2E4" },
    JE: { light: "#0099AA", dark: "#4ED2E4" },
    JW: { light: "#0099AA", dark: "#4ED2E4" },
    CR: { light: "#70A200", dark: "#B8D76B" },
    CP: { light: "#70A200", dark: "#B8D76B" },
    EW: { light: "#009645", dark: "#71CE8D" },
    CG: { light: "#009645", dark: "#71CE8D" },
    NS: { light: "#E23716", dark: "#FC8061" },
    NE: { light: "#8600A3", dark: "#C360C7" },
    CC: { light: "#FA9F0D", dark: "#FCD452" },
    DT: { light: "#0070D6", dark: "#5BB1FA" },
    TE: { light: "#C46F26", dark: "#E49E6C" },
    BP: { light: "#5F6C5D", dark: "#9CAA9A" },
    ST: { light: "#5F6C5D", dark: "#9CAA9A" },
    SE: { light: "#5F6C5D", dark: "#9CAA9A" },
    SW: { light: "#5F6C5D", dark: "#9CAA9A" },
    PT: { light: "#5F6C5D", dark: "#9CAA9A" },
    PE: { light: "#5F6C5D", dark: "#9CAA9A" },
    PW: { light: "#5F6C5D", dark: "#9CAA9A" }
};

export const crowdMap = {
    l: { label: "Low", color: "#288447" },
    m: { label: "Moderate", color: "#d78100" },
    h: { label: "High", color: "#cf3535" },
    NA: { label: "Unavailable", color: "#81878d" }
};