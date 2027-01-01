import { decodeVolumeQuery } from "../../lib/volume/query";
import { fetchJson } from "../storage.server";
import { loadBusVolume } from "./bus.server";
import { loadTrainVolume } from "./train.server";
import type { VolumePeriods } from "../../lib/volume/types";

export async function loadVolume(params: URLSearchParams) {
    const query = decodeVolumeQuery(params);
    const periods = (await fetchJson<VolumePeriods>("pv/periods.json", { optional: true, cache: "no-store" }))?.[query.mode] ?? [];
    const requested = (params.get("Period") ?? "").trim(), period = /^\d{6}$/.test(requested) ? requested : (periods.at(-1) ?? "");
    if (!period) return { periods, period, data: {} };
    return { periods, period, ...await (query.mode === "bus" ? loadBusVolume(query, period) : loadTrainVolume(query, period)) };
}
