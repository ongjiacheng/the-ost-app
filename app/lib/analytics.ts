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
