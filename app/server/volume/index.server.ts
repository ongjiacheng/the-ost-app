import type { VolumePeriods, VolumeQuery } from "../../lib/volume";
import { fetchJson } from "../storage.server";
import { loadBusVolume } from "./bus.server";
import { loadTrainVolume } from "./train.server";

export async function loadVolume(params: URLSearchParams) {
    const mode = params.get("Mode") === "train" ? "train" : "bus";
    const list = (key: string) => params.getAll(key).map(code => code.trim()).filter(Boolean), node = list("Node");
    const valid = (code: string) => mode === "train" || /^\d{5}$/.test(code);
    const query: VolumeQuery = node.length ? { mode, node }
        : mode === "train" ? { mode, origins: list("Origin").filter(valid), dests: list("Destination").filter(valid), line: params.get("Line")?.trim().toUpperCase() }
            : { mode, origins: list("Origin").filter(valid), dests: list("Destination").filter(valid), service: params.get("Service")?.trim() ?? "", direction: Number(params.get("Direction")) };
    const periods = (await fetchJson<VolumePeriods>("pv/periods.json", { optional: true, cache: "no-store" }))?.[query.mode] ?? [];
    const requested = (params.get("Period") ?? "").trim(), period = /^\d{6}$/.test(requested) ? requested : (periods.at(-1) ?? "");
    if (!period) return { periods, period, data: {} };
    return { periods, period, ...await (query.mode === "bus" ? loadBusVolume(query, period) : loadTrainVolume(query, period)) };
}
