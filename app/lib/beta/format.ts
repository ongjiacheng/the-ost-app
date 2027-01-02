import abbreviations from "../../assets/abbreviations.json";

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

export function formatCrowd(level?: string) {
    const dots: Record<string, string> = { Low: "●○○", Medium: "●●○", High: "●●●" };
    return level && dots[level] ? `${dots[level]} ${level} crowd` : "Crowd unavailable";
}
