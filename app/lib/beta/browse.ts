export function buildBrowseHash(hash: string) {
    try { return decodeURIComponent(hash.replace(/^#/, "")); } catch { return ""; }
}

export function formatBrowseOption(option: { label: string; count?: number }) {
    return option.count === undefined ? option.label : `${option.label} (${option.count})`;
}

export function buildSearchMatch(query: string, values: (string | undefined)[]) {
    const text = values.filter(Boolean).join(" ").toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}
