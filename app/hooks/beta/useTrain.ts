import { useEffect, useMemo, useRef, useState } from "react";
import { useRevalidator } from "react-router";
import { buildStationSchedules, buildTrainBrowse, buildTrainNetwork, getTrainFocus } from "../../lib/beta/train";
import { GTFS_TTL, clearCache } from "../../lib/cache";
import { trainLines } from "../../lib/train/catalog";
import { collectTrainLegs } from "../../lib/train/runs";
import { serviceHref, type View } from "../../lib/transport";
import { buildTrainScope, buildTrainVolume } from "../../lib/volume/train";
import { useClock } from "../useClock";
import { useLoaderCache } from "../useLoaderCache";
import { useTrainCrowd } from "../useTrainCrowd";
import { useVolumeData } from "../useVolumeData";
import { usePageNavigate as useNavigate } from "./useUI";
import type { DailyTimingRow } from "../../lib/train/timings";
import type { TrainPattern } from "../../lib/train/types";
import type { loadTrain } from "../../server/beta/services.server";

export type TrainSelection = { code: string; trip: number; run: number; departure: number };

export function useTrainBrowse(lrt: boolean, line?: string) {
    const [search, setSearch] = useState(""), navigate = useNavigate();
    const groups = useMemo(() => buildTrainBrowse(lrt, line, search), [lrt, line, search]);
    const scope = useMemo(() => Object.keys(trainLines).filter(id => id.endsWith("LRT") === lrt), [lrt]);
    const select = (id: string) => {
        if (id === (line ?? "all")) return;
        navigate(id === "all" ? (lrt ? "/lrt" : "/mrt") : serviceHref({ mode: "train", code: id }), { preventScrollReset: true });
    };
    return { search, setSearch, groups, scope, select };
}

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

export function useStationTimings(station: { codes: string[]; lines: string[]; timings: DailyTimingRow[] }, now: number) {
    const time = useClock(now), [selection, setWeekly] = useState<boolean>();
    const [selected, setSelected] = useState<TrainSelection | null>(null), crowd = useTrainCrowd(station.lines);
    const schedules = useMemo(() => buildStationSchedules(station, time), [station, time]);
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length));
    return { time, selected, setSelected, crowd, schedules, weekly, setWeekly };
}

export function useStationJourney(selected: TrainSelection | null, trips: TrainPattern[], time: number) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = useMemo(
        () => selected ? collectTrainLegs(trips, selected.trip, selected.run, selected.code, selected.departure) : undefined,
        [selected, trips]
    );
    useEffect(() => {
        if (!selected) return;
        const frame = requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" }));
        return () => cancelAnimationFrame(frame);
    }, [selected]);
    return { anchor, data, active: data ? getTrainFocus(data.legs, time) : undefined };
}
