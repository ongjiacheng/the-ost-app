export function buildSearchMatch(query: string, values: (string | undefined)[]) {
    const text = values.filter(Boolean).join(" ").toLowerCase();
    return query.trim().toLowerCase().split(/\s+/).every(word => text.includes(word));
}
