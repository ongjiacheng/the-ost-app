export function buildBrowseHash(hash: string) {
    try { return decodeURIComponent(hash.replace(/^#/, "")); } catch { return ""; }
}

export function formatBrowseOption(option: { label: string; count?: number }) {
    return option.count === undefined ? option.label : `${option.label} (${option.count})`;
}
