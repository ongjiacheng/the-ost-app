import abbreviations from "../assets/abbreviations.json";

export function expandRoadName(road: string): string {
    return road.split(/\s+/).map(word => (abbreviations as Record<string, string>)[word] ?? word).join(" ");
}

export function slugifyStation(name: string): string {
    return name.replace(/ (?:\([A-Z]+\d+\)|- .*Loop.*)$/, "").toLowerCase()
        .replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "");
}

export function compareNumeric(a: string, b: string): number {
    return a.localeCompare(b, "en", { numeric: true });
}

export function formatSearchDistance(meters: number) {
    return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function buildSearchMatch(query: string, values: (string | undefined)[]) {
    const text = values.filter(Boolean).join(" ").toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}
