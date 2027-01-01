import { useEffect, useMemo, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import SubwayIcon from "@mui/icons-material/Subway";
import TramIcon from "@mui/icons-material/Tram";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import stations from "../../assets/stations.json";
import { useLoaderCache } from "../../hooks/useLoaderCache";
import { useVolumeData } from "../../hooks/useVolumeData";
import { GTFS_TTL, clearCache } from "../../lib/cache";
import { getTrainLine, trainLines } from "../../lib/train/catalog";
import { serviceHref, type View } from "../../lib/transport";
import { buildTrainScope, buildTrainVolume } from "../../lib/volume/train";
import Header from "../layout/Header";
import Toggle from "../Toggle";
import ServicePage from "../service/ServicePage";
import Title from "../layout/Title";
import TrainMap from "./TrainMap";
import TrainTable from "./TrainTable";
import TrainVolume from "./TrainVolume";
import type { loadTrain } from "../../server/services.server";

type Props = { mode: "mrt" | "lrt"; data: Awaited<ReturnType<typeof loadTrain>> };

export default function TrainPage({ mode, data }: Props) {
    const navigate = useNavigate(), { revalidate } = useRevalidator(), lrt = mode === "lrt", label = lrt ? "LRT" : "MRT", { line } = data;
    const group = line ? getTrainLine(line) : undefined;
    useLoaderCache(`train:${line ?? "ALL"}`, data, GTFS_TTL);
    useEffect(() => {
        const timer = setInterval(() => { clearCache("train:"); revalidate(); }, GTFS_TTL);
        return () => clearInterval(timer);
    }, [revalidate]);
    const [view, setView] = useState<View>("info"), [pick, setPick] = useState({ from: line ?? "ALL", to: line ?? "ALL" });
    const { from: orig, to: dest } = pick, active = view === "volume";
    const { from, to, same, tracks, target, query } = useMemo(() => buildTrainScope(data, orig, dest), [data, orig, dest]);
    const volume = useVolumeData(active, query);
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildTrainVolume(
        from, to, same, tracks, counts, filter, typeof selected === "string" ? selected : null, flow,
        estimated ? entry?.segments : undefined, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, from, same, selected, to, tracks]);
    const lock = orig !== dest && volume.selected !== null && !(
        from.some(n => n.code === volume.selected) && to.some(n => n.code === volume.selected)
    );

    return (
        <ServicePage
            mode="train" view={view} onChange={next => { setView(next); if (next === "info") volume.setSelected(null); }}
            map={
                <TrainMap {...data} volume={overlay} target={target} onSelect={volume.setSelected} onFlow={volume.setFlow} lockFlow={lock} />
            }
            info={group ? <TrainTable table={group.stations} lrt={lrt} /> : stations.filter(
                item => item.line.endsWith(` ${label} Line`)
            ).map(item => (
                <Stack component="section" key={item.line} sx={{ mt: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{item.line}</Typography>
                    <TrainTable table={item.stations} lrt={lrt} />
                </Stack>
            ))}
            volume={
                <TrainVolume
                    from={orig} to={dest} state={volume}
                    onFrom={next => {
                        setPick(prev => ({ from: next, to: line && next !== line ? line : prev.to }));
                        volume.setSelected(null);
                    }}
                    onTo={next => {
                        setPick(prev => ({ from: line && next !== line ? line : prev.from, to: next }));
                        volume.setSelected(null);
                    }}
                />
            }
        >
            <Header
                breadcrumbs={line
                    ? [{ label: "Home", to: "/" }, { label, to: lrt ? "/lrt" : "/mrt" }, { label: line }]
                    : [{ label: "Home", to: "/" }, { label }]}
                title={line && group ? <Title mode="train" code={line} name={group.line} /> : label}
                icon={line ? undefined : lrt
                    ? <TramIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    : <SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
                action={
                    <Toggle
                        ariaLabel="Line"
                        value={line ?? "all"}
                        options={[
                            { value: "all", label: "All" },
                            ...Object.keys(trainLines).filter(id => id.endsWith("LRT") === lrt).map(id => ({ value: id, label: id })),
                        ]}
                        onChange={id => {
                            if (id === (line ?? "all")) return;
                            navigate(id === "all" ? (lrt ? "/lrt" : "/mrt") : serviceHref({ mode: "train", code: id }), {
                                preventScrollReset: Boolean(line),
                            });
                        }}
                    />
                }
            />
        </ServicePage>
    );
}
