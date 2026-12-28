import type { ThemeColorsType } from "./types";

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

export const lines: Record<string, { prefixes: string[]; crowd: string[] }> = {
    EWL: { prefixes: ["EW", "CG"], crowd: ["EWL", "CGL"] },
    NSL: { prefixes: ["NS"], crowd: ["NSL"] },
    NEL: { prefixes: ["NE"], crowd: ["NEL"] },
    CCL: { prefixes: ["CC"], crowd: ["CCL", "CEL"] },
    DTL: { prefixes: ["DT"], crowd: ["DTL"] },
    TEL: { prefixes: ["TE"], crowd: ["TEL"] },
    BPLRT: { prefixes: ["BP"], crowd: ["BPL"] },
    SKLRT: { prefixes: ["ST", "SE", "SW"], crowd: ["SLRT"] },
    PGLRT: { prefixes: ["PT", "PE", "PW"], crowd: ["PLRT"] },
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