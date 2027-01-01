import type { VolumeQuery } from "./types";

export function encodeVolumeQuery(query: VolumeQuery) {
    const params = new URLSearchParams({ Mode: query.mode });
    if ("node" in query) query.node.forEach(code => params.append("Node", code));
    else {
        if (query.mode === "train") {
            if (query.line) params.set("Line", query.line);
        } else if (query.service && query.direction) {
            params.set("Service", query.service);
            params.set("Direction", String(query.direction));
        }
        query.origins.forEach(code => params.append("Origin", code));
        query.dests.forEach(code => params.append("Destination", code));
    }
    return params.toString();
}

export function decodeVolumeQuery(params: URLSearchParams): VolumeQuery {
    const mode = params.get("Mode") === "train" ? "train" : "bus";
    const list = (key: string) => params.getAll(key).map(code => code.trim()).filter(Boolean);
    const node = list("Node");
    if (node.length) return { mode, node };
    const valid = (code: string) => mode === "train" || /^\d{5}$/.test(code);
    const origins = list("Origin").filter(valid), dests = list("Destination").filter(valid);
    return mode === "train" ? { mode, origins, dests, line: params.get("Line")?.trim().toUpperCase() }
        : { mode, origins, dests, service: params.get("Service")?.trim() ?? "", direction: Number(params.get("Direction")) };
}

export function volumeKey(scope: string, period: string) {
    return period ? `${scope}&Period=${encodeURIComponent(period)}` : scope;
}
