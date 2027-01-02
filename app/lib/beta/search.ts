export type Coordinates = [number, number];
export type SearchEntry = [string, string, (Coordinates | Coordinates[])?];
export type SearchOption = { label: string; to: string; target?: SearchEntry[2]; words: string[]; meters?: number };

export function parseSearchOption([label, to, target]: SearchEntry): SearchOption {
    return { label, to, target, words: label.toLowerCase().split(/\s+/) };
}

export function getSearchDistance([x, y]: Coordinates, target: Coordinates | Coordinates[]) {
    const scale = Math.cos(y * Math.PI / 180);
    const measure = ([u, v]: Coordinates) => Math.hypot((u - x) * scale, v - y) * 111_320;
    if (!Array.isArray(target[0])) return measure(target as Coordinates);
    return (target as Coordinates[]).reduce((min, point) => Math.min(min, measure(point)), Infinity);
}

export function filterSearchOptions(options: SearchOption[], query: string, position: Coordinates | null) {
    const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
    const matches: SearchOption[] = [];
    for (const option of options) {
        if (!words.every(word => option.words.some(part => part.startsWith(word)))) continue;
        if (position) {
            if (option.target) matches.push({ ...option, meters: getSearchDistance(position, option.target) });
        } else {
            matches.push(option);
            if (matches.length === 30) break;
        }
    }
    return position ? matches.sort((a, b) => a.meters! - b.meters!).slice(0, 30) : matches;
}

export function formatSearchDistance(meters: number) {
    return meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`;
}

export function buildSearchMatch(query: string, values: (string | undefined)[]) {
    const text = values.filter(Boolean).join(" ").toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}
