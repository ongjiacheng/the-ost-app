import { useEffect, useMemo, useState } from "react";
import { useRevalidator } from "react-router";
import { GTFS_TTL, clearCache } from "../../lib/beta/cache";
import { buildTrainNetwork } from "../../lib/beta/train/catalog";
import { buildTrainScope, buildTrainVolume } from "../../lib/volume/train";
import { useLoaderCache } from "./useLoaderCache";
import { useVolumeData } from "./useVolumeData";
import type { View } from "../../lib/transport";
import type { loadTrain } from "../../server/beta/services.server";

export function useTrainService(data: Awaited<ReturnType<typeof loadTrain>>, scope: string[]) {
    const { revalidate } = useRevalidator(), { line } = data;
    const [view, setView] = useState<View>("info"), [pick, setPick] = useState({ from: line ?? "ALL", to: line ?? "ALL" });
    useLoaderCache(`train:${line ?? "ALL"}`, data, GTFS_TTL);
    useEffect(() => {
        const timer = setInterval(() => { clearCache("train:"); revalidate(); }, GTFS_TTL);
        return () => clearInterval(timer);
    }, [revalidate]);
    const { from: orig, to: dest } = pick, active = view === "volume";
    const { from, to, same, tracks, target, query } = useMemo(() => buildTrainScope(data, orig, dest), [data, orig, dest]);
    const browsing = useMemo(() => active ? data : buildTrainNetwork(data, scope), [active, data, scope]);
    const volume = useVolumeData(active, query);
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildTrainVolume(
        from, to, same, tracks, counts, filter, typeof selected === "string" ? selected : null, flow,
        estimated ? entry?.segments : undefined, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, from, same, selected, to, tracks]);
    const lock = orig !== dest && selected !== null && !(from.some(node => node.code === selected) && to.some(node => node.code === selected));
    const change = (next: View) => { setView(next); if (next === "info") volume.setSelected(null); };
    const setFrom = (next: string) => { setPick(prev => ({ ...prev, from: next })); volume.setSelected(null); };
    const setTo = (next: string) => { setPick(prev => ({ ...prev, to: next })); volume.setSelected(null); };
    return { view, pick, volume, browsing, overlay, target, lock, change, setFrom, setTo };
}
