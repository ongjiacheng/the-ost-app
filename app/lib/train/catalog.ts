import stations from "../../assets/stations.json";
import { slugifyStation } from "../format";
import type { ThemeColors } from "../transport";
import type { TrainStation } from "./types";

export const trainLines: Record<string, { prefixes: string[]; crowd: string[] }> = {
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

export const trainThemeMap: Record<string, ThemeColors> = {
    JR: { light: "#0099AA", dark: "#4ED2E4" }, JS: { light: "#0099AA", dark: "#4ED2E4" },
    JE: { light: "#0099AA", dark: "#4ED2E4" }, JW: { light: "#0099AA", dark: "#4ED2E4" },
    CR: { light: "#70A200", dark: "#B8D76B" }, CP: { light: "#70A200", dark: "#B8D76B" },
    EW: { light: "#009645", dark: "#71CE8D" }, CG: { light: "#009645", dark: "#71CE8D" },
    NS: { light: "#E23716", dark: "#FC8061" }, NE: { light: "#8600A3", dark: "#C360C7" },
    CC: { light: "#FA9F0D", dark: "#FCD452" }, DT: { light: "#0070D6", dark: "#5BB1FA" },
    TE: { light: "#C46F26", dark: "#E49E6C" }, BP: { light: "#5F6C5D", dark: "#9CAA9A" },
    ST: { light: "#5F6C5D", dark: "#9CAA9A" }, SE: { light: "#5F6C5D", dark: "#9CAA9A" },
    SW: { light: "#5F6C5D", dark: "#9CAA9A" }, PT: { light: "#5F6C5D", dark: "#9CAA9A" },
    PE: { light: "#5F6C5D", dark: "#9CAA9A" }, PW: { light: "#5F6C5D", dark: "#9CAA9A" },
};

export const lightTrainLines = new Set(["CC", "CR", "CP"]);
export const separateStations = new Set(["BP6", "DT1", "EW2", "DT32", "NS21", "DT11"]);

export const trainLoadMap = {
    l: { label: "Low", color: "#288447" }, m: { label: "Medium", color: "#d78100" },
    h: { label: "High", color: "#cf3535" }, NA: { label: "Unavailable", color: "#81878d" },
};

export const trainStations = stations.flatMap(group => group.stations).reduce((map, station) => {
    const slug = slugifyStation(station.english);
    return map.set(slug, [...(map.get(slug) ?? []), station]);
}, new Map<string, TrainStation[]>());

export const trainGraph = new Map(stations.flatMap(group => group.stations.flatMap(({ english, code }) =>
    code.split(" ").map(id => [id, { name: english, previous: [] as string[], next: [] as string[] }] as const)
)));
for (const prefix of new Set([...trainGraph.keys()].map(code => code.slice(0, 2)))) {
    const path = [...trainGraph.keys()].filter(code => code.startsWith(prefix));
    if (["SE", "SW", "PE", "PW"].includes(prefix)) { path.unshift(prefix[0] + "TC"); path.push(prefix[0] + "TC"); }
    for (let i = 1; i < path.length; i++) {
        trainGraph.get(path[i - 1])!.next.push(path[i]);
        trainGraph.get(path[i])!.previous.push(path[i - 1]);
    }
}
for (const [from, to, side] of [["CC34", "CC4", "previous"], ["BP13", "BP6", "next"]] as const) {
    trainGraph.get(from)!.next.push(to);
    trainGraph.get(to)![side].push(from);
}

export function getTrainLine(line: string) {
    const prefix = trainLines[line]?.prefixes[0];
    return prefix ? stations.find(group => group.stations.some(station => station.code.startsWith(prefix))) : undefined;
}

export function stationCodes(rows: TrainStation[]) {
    return [...new Set(rows.flatMap(row => row.code.split(" ")))];
}

const identities = new Map([...trainStations].flatMap(([slug, rows]) => {
    const ids = stationCodes(rows);
    const info = { id: ids[0], codes: ids.join(" "), name: rows[0].english, rows };
    return [slug, ...ids].map(key => [key, info] as const);
}));

export function resolveStation(key: string) {
    return identities.get(key) ?? key.split(/[-/]/).map(code => identities.get(code)).find(Boolean);
}

export function getTrainStation(key: string) {
    return identities.get(key)?.rows;
}
