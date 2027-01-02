import type { FeatureCollection } from "geojson";
import { compareNumeric } from "./format";
import { nearestPoint } from "./geometry";
import { buildSearchMatch } from "./search";
import { resolveStation, trainGraph } from "./train";
import type { PlaybackStatus } from "./video";

export const pcThemeMap: Record<string, string> = {
    "Round Island Route": "#CD2E2E",
    "Eastern Corridor": "#860B76",
    "Central Corridor": "#0088D5",
    "Rail Corridor": "#454545",
    "Coast to Coast Central Trail": "#653F0C",
    "Coast to Coast Southern Trail": "#653F0C",
    "Coast to Coast Northern Trail": "#653F0C",
    "Eastern Coastal Loop": "#007E7A",
    "Central Urban Loop": "#C30068",
    "North Eastern Riverine Loop": "#8037A1",
    "Northern Explorer Loop": "#007769",
    "Western Adventure Loop": "#162784",
    "Southern Ridges Loop": "#36892F",
    "Bukit Timah - Rochor Green Corridor": "#D60035",
};

export function pcHref(id: string) {
    return `/pc/${encodeURIComponent(id)}`;
}

export function buildPCBrowse(network: FeatureCollection | undefined, route: string, search: string) {
    if (!network) return { routes: [] as string[], rows: [] as { id: string; title: string; routes: string[] }[] };
    const pcs = new Map<string, { id: string; title: string; routes: Set<string> }>();
    for (const { properties } of network.features) {
        if (typeof properties?.id !== "string" || typeof properties.title !== "string") continue;
        const { id, title } = properties;
        const item = pcs.get(id) ?? pcs.set(id, { id, title, routes: new Set() }).get(id)!;
        if (Array.isArray(properties.routes)) for (const name of properties.routes) if (typeof name === "string") item.routes.add(name);
    }
    const all = [...pcs.values()].map(item => ({ ...item, routes: [...item.routes] })).sort((a, b) => compareNumeric(a.title, b.title));
    const used = new Set(all.flatMap(item => item.routes));
    const routes = [
        ...Object.keys(pcThemeMap).filter(name => used.has(name)),
        ...(all.some(item => !item.routes.length) ? ["Other"] : []),
    ];
    const rows = all.filter(item =>
        (route === "all" || (route === "Other" ? !item.routes.length : item.routes.includes(route)))
        && buildSearchMatch(search, [item.title, ...item.routes])
    );
    return { routes, rows };
}

export function buildPCNetwork(network: FeatureCollection | undefined, route: string): FeatureCollection | undefined {
    if (!network || route === "all") return network;
    return {
        ...network,
        features: network.features.filter(({ properties }) => {
            const list: unknown[] = Array.isArray(properties?.routes) ? properties.routes : [];
            return route === "Other" ? !list.length : list.includes(route);
        }),
    };
}

export function formatPCDescription(pc: PC) {
    const first = pc.direction[0];
    return `${pc.title} is a park connector`
        + (pc.routes.names.length ? ` along the ${new Intl.ListFormat("en").format(pc.routes.names)}` : "")
        + (first ? ` connecting ${first.start.pc || first.start.road} and ${first.end.pc || first.end.road}` : "") + ".";
}

export type PC = {
    id: string;
    title: string;
    video_id: string;
    published_at: string;
    routes: { names: string[]; sections: { bound: string; start: number; end: number; names: string[]; }[]; };
    direction: Array<{
        bound: string;
        next?: { id: string; bound: string; time: number; };
        tracks: { time: number; coordinate: [number, number]; }[];
    } & Record<"start" | "end", { road: string; pc: string; time: number; }>>;
    labels: { time: number; text: string; link: { id: string; time: number; } | null; }[];
};

export type PCDirection = PC["direction"][number];
export type PCPoint = PCDirection["tracks"][number];
export type PCState = { time?: number; autoplay?: boolean; position?: [number, number]; bound?: string };
export type PCLink = { bound: string; start: number; end: number; coordinates: [number, number][] };
export type PCCall = { time: number; entries: (PC["labels"][number] & { station?: string })[] };

export function selectPCDirection(pc: PC, state?: PCState) {
    return pc.direction.find(dir => state?.bound ? dir.bound === state.bound
        : state?.time !== undefined && dir.start.time <= state.time && state.time <= dir.end.time) ?? pc.direction[0];
}

export function clampPCTime(dir: PCDirection, time: number) {
    return Math.min(Math.max(time, dir.start.time), dir.end.time);
}

export function resolvePCTime(dir: PCDirection, state?: PCState) {
    const time = state?.time ?? (state?.position && nearestPoint(state.position, dir.tracks)?.time);
    return clampPCTime(dir, time ?? dir.start.time);
}

const order = new Map([...trainGraph.keys()].map((code, i) => [code, i]));

export function buildPCCalls(labels: PC["labels"], dir: PCDirection): PCCall[] {
    const groups = new Map<number, PCCall["entries"]>();
    for (const label of labels) {
        const { time } = label;
        if (time < dir.start.time || time > dir.end.time) continue;
        const text = label.text.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim();
        const code = text.split(/\W+/).filter(token => order.has(token)).sort((a, b) => order.get(a)! - order.get(b)!)[0];
        const entries = groups.get(time) ?? [];
        entries.push({ ...label, text, station: code ? resolveStation(code)?.name : undefined });
        groups.set(time, entries);
    }
    return [...groups].sort(([a], [b]) => a - b).map(([time, entries]) => ({
        time, entries: entries.sort((a, b) => a.text.localeCompare(b.text)),
    }));
}

export function buildPCLinks(dir: PCDirection, calls: PCCall[], linked: Record<string, PCLink[]>) {
    const result = new Set<PCLink>();
    function add({ id, time }: { id: string; time: number }, fallback = false) {
        const match = linked[id]?.find(link => link.start <= time && time <= link.end) ?? (fallback ? linked[id]?.[0] : undefined);
        if (match) result.add(match);
    }
    if (dir.next) add(dir.next, true);
    for (const { entries } of calls) for (const { link } of entries) if (link) add(link);
    return [...result];
}

export function getPCPosition(points: PCPoint[], time: number) {
    return Math.max(0, points.findLastIndex(point => point.time <= time));
}

export function getPCStatuses(calls: PCCall[], time: number): PlaybackStatus[] {
    return calls.map((call, i) => time >= call.time
        ? i === calls.length - 1 || time < call.time + 4 ? "current" : "previous"
        : i === 0 || time >= calls[i - 1].time + 4 ? "next" : "later");
}
