import type { FeatureCollection } from "geojson";
import { compareNumeric } from "../format";
import type { ThemeColors } from "../transport";
import type { PC } from "./types";

export const pcThemeMap: Record<string, ThemeColors> = {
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
    "Bukit Timah - Rochor Green Corridor": { light: "#E96075", dark: "#D60035" },
};

export function pcHref(id: string) {
    return `/pc/${encodeURIComponent(id)}`;
}

export function buildPCIndex(network: FeatureCollection) {
    const pcs = new Map<string, string>();
    for (const { properties } of network.features) {
        if (typeof properties?.id === "string" && typeof properties.title === "string") pcs.set(properties.id, properties.title);
    }
    return [...pcs].sort(([, a], [, b]) => compareNumeric(a, b));
}

export function formatPCDescription(pc: PC) {
    const first = pc.direction[0];
    return `${pc.title} is a park connector`
        + (pc.routes.names.length ? ` along the ${new Intl.ListFormat("en").format(pc.routes.names)}` : "")
        + (first ? ` connecting ${first.start.pc || first.start.road} and ${first.end.pc || first.end.road}` : "") + ".";
}
