import type { Position } from "geojson";
import { slugifyStation } from "./format";
import { lightTrainLines, separateStations, trainLines, trainThemeMap } from "./train";

export type ThemeColors = { light: string; dark: string };
export type Mode = "bus" | "train";
export type NodeKind = "stop" | "station";
export type View = "info" | "volume";
export type Flow = "from" | "to";
export type NodeRef = { code: string; codes?: string; name: string; coordinates?: Position };
type ServiceRef = { mode: Mode; code: string };
export type CallRef = NodeRef & { id: number; coordinates: Position };
export type Coordinates = [number, number];
export type SearchEntry = [string, string, (Coordinates | Coordinates[])?];
export type SearchOption = { label: string; to: string; target?: SearchEntry[2]; words: string[]; meters?: number };
export type Video = { channelTitle: string; videoId: string; position: number; publishedAt: string; title: string; description?: string };
export type Hyperlapse = Video & { Direction: number; ServiceNo: string };
export type Timecode = { code: string; time: number[] };
export type PlaybackStatus = "previous" | "current" | "next" | "later";

export const common = { black: "#222", white: "#FFF" };
export const stopColors = { bgcolor: "#A1D242", color: common.black };

export function nodeHref(kind: NodeKind, value: string) {
    return `/${kind}/${encodeURIComponent(kind === "station" ? slugifyStation(value) : value)}`;
}

export function serviceHref({ mode, code }: ServiceRef, stop?: string, visit?: number) {
    const path = `/${mode}/${encodeURIComponent(mode === "train" ? code.toLowerCase() : code)}`;
    return stop ? `${path}?stop=${stop}${!visit ? "" : `&visit=${visit}`}` : path;
}

export function buildPage(path: string) {
    if (path.length > 512) return null;
    path = path.replace(/\/+$/, "") || "/";
    if (/^\/(?:bus|mrt|lrt|walk|cycle)?$/.test(path)) return path;
    const match = path.match(/^(\/(?:stop|station|bus|train|pc)\/)(.+)$/);
    if (!match) return null;
    try {
        const value = decodeURIComponent(match[2]);
        return /[/\\?#\p{Cc}]/u.test(value) ? null : `${match[1]}${encodeURIComponent(value)}`;
    } catch { return null; }
}

export function buildCaplets(code: string, large = false, vertical = false) {
    const ids = code.trim().split(/\s+/).filter(Boolean), joined = !vertical && ids.length > 1 && !ids.every(id => separateStations.has(id));
    const radius = large ? "0.5em" : "0.375em";
    return ids.map((id, i) => {
        const prefix = trainLines[id]?.prefixes[0] ?? id.slice(0, 2);
        const borderRadius = !joined ? `${radius} / 50%`
            : i === 0 ? `${radius} 0 0 ${radius} / 50% 0 0 50%`
                : i === ids.length - 1 ? `0 ${radius} ${radius} 0 / 0 50% 50% 0` : "0";
        return {
            id, joined, borderRadius, label: id.replace(/^([A-Z]{2})(?=\d)/, "$1 "),
            bgcolor: trainThemeMap[prefix]?.light, color: lightTrainLines.has(prefix) ? common.black : common.white,
        };
    });
}
