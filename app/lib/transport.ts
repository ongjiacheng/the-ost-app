import type { Position } from "geojson";
import { slugifyStation } from "./format";

export type ThemeColors = { light: string; dark: string };
export type Mode = "bus" | "train";
export type NodeKind = "stop" | "station";
export type View = "info" | "volume";
export type Flow = "from" | "to";
export type NodeRef = { code: string; codes?: string; name: string; coordinates?: Position };
type ServiceRef = { mode: Mode; code: string };
export type CallRef = NodeRef & { id: number; coordinates: Position };

export function nodeHref(kind: NodeKind, value: string) {
    return `/${kind}/${encodeURIComponent(kind === "station" ? slugifyStation(value) : value)}`;
}

export function serviceHref({ mode, code }: ServiceRef, stop?: string, visit?: number) {
    const path = `/${mode}/${encodeURIComponent(mode === "train" ? code.toLowerCase() : code)}`;
    return stop ? `${path}?stop=${stop}${!visit ? "" : `&visit=${visit}`}` : path;
}
