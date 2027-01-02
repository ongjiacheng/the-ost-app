import { useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { FormControl, InputLabel, MenuItem, Select, Typography } from "@mui/material";
import { useTrainService } from "../../hooks/useTrain";
import { buildStationCodes, buildTrainBrowse, formatTrainLine, getTrainLine, getTrainStation, trainLines } from "../../lib/train";
import { nodeHref, serviceHref } from "../../lib/transport";
import { getVolumeScale, groupTrainVolumes } from "../../lib/volume";
import { useTrainMap } from "../../maps/useTrainMap";
import { BrowseCard, BrowseCategories, BrowseGrid } from "../shared/Browse";
import { StationCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import Section from "../shared/Section";
import ServicePage from "../shared/ServicePage";
import VolumeOverlay from "../volume/VolumeOverlay";
import VolumeTable from "../volume/VolumeTable";
import TrainAlerts from "./TrainAlerts";
import type { loadTrain } from "../../server/services.server";

export default function TrainPage({ data, mode = "all" }: { data: Awaited<ReturnType<typeof loadTrain>>; mode?: "all" | "mrt" | "lrt" }) {
    const { line } = data, lrt = line ? line.endsWith("LRT") : mode === "lrt", navigate = useNavigate();
    const label = line ? (lrt ? "LRT" : "MRT") : mode === "all" ? "Train" : mode.toUpperCase();
    const group = line ? getTrainLine(line) : undefined, [search, setSearch] = useState("");
    const groups = useMemo(() => buildTrainBrowse(mode, line, search), [mode, line, search]);
    const scope = useMemo(() => Object.keys(trainLines).filter(id => mode === "all" || id.endsWith("LRT") === (mode === "lrt")), [mode]);
    const select = (id: string) => {
        if (id === (line ?? mode)) return;
        const to = id === "all" ? "/train" : id === "mrt" || id === "lrt" ? `/train/${id}` : serviceHref({ mode: "train", code: id });
        navigate(to, { preventScrollReset: true });
    };
    const { view, pick, volume, browsing, overlay, target, lock, alerts, suspended, change, setFrom, setTo } = useTrainService(data, scope);
    const map = useTrainMap({ ...browsing, scope, suspended, volume: overlay, target, onSelect: volume.setSelected });
    const { from, to } = pick, both = from === "ALL" && to === "ALL";
    const [origins, dests] = useMemo(() => {
        if (view !== "volume") return [[], []];
        const rows = (id: string) => id === "ALL"
            ? Object.keys(trainLines).map(code => ({
                id: code, code, name: (getTrainLine(code)?.line ?? code).replace(/ (?:MRT|LRT) Line$/, ""),
                to: serviceHref({ mode: "train", code }), caplet: <StationCaplet code={code} />,
            }))
            : (getTrainLine(id)?.stations ?? []).map(station => {
                const code = station.code.split(" ")[0];
                return {
                    id: code, code, name: station.english,
                    to: nodeHref("station", station.english), caplet: <StationCaplet code={station.code} />,
                };
            });
        return [rows(from), rows(to)];
    }, [from, to, view]);
    const counts = useMemo(
        () => view === "volume" && volume.data ? groupTrainVolumes(volume.data, from, to) : undefined, [from, to, view, volume.data]
    );
    const scale = getVolumeScale("train", volume.day) * (both ? 50 : from === "ALL" || to === "ALL" ? 5 : 1);
    const options = [
        <MenuItem key="ALL" value="ALL">All</MenuItem>,
        ...Object.keys(trainLines).map(id => <MenuItem key={id} value={id}>{id}</MenuItem>),
    ];
    return (
        <ServicePage
            mode="train" title="Stations" view={view} onChange={change}
            header={
                <Header
                    breadcrumbs={line
                        ? [{ label: "Home", to: "/" }, { label, to: lrt ? "/train/lrt" : "/train/mrt" }, { label: line }]
                        : mode === "all" ? [{ label: "Home", to: "/" }, { label: "Train" }]
                            : [{ label: "Home", to: "/" }, { label: "Train", to: "/train" }, { label }]}
                    badge={line && <StationCaplet code={line} large />}
                    title={group ? formatTrainLine(group.line) : label}
                    description="Select a station on the map, follow scheduled train positions, or browse the station list below."
                />
            }
            map={<Section title="Explore Stations">
                {view === "info" && <TrainAlerts alerts={alerts} />}
                <MapView
                    ref={map} label={`${group ? formatTrainLine(group.line) : "Train"} stations and scheduled train positions`} variant="overview"
                >
                    {overlay && (
                        <VolumeOverlay volume={overlay} onFlow={lock ? undefined : volume.setFlow} onClear={() => volume.setSelected(null)} />
                    )}
                </MapView>
            </Section>}
        >
            {view === "info" ? <BrowseCategories
                label="Line" value={line ?? mode} search={search} placeholder="Search station names or codes"
                onSearch={setSearch} onChange={select} options={[
                    { value: "all", label: "All" },
                    { value: "mrt", label: "MRT" },
                    ...Object.keys(trainLines).filter(id => !id.endsWith("LRT")).map(id => ({
                        value: id, label: formatTrainLine(getTrainLine(id)?.line ?? id),
                    })),
                    { value: "lrt", label: "LRT" },
                    ...Object.keys(trainLines).filter(id => id.endsWith("LRT")).map(id => ({
                        value: id, label: formatTrainLine(getTrainLine(id)?.line ?? id),
                    })),
                ]}
            >
                {!groups.length && <Typography role="status" sx={{ py: 3 }}>No matching stations.</Typography>}
                {groups.map(item => (
                    <Section title={formatTrainLine(item.line)} key={item.line} level="h3" sx={{ mt: 3 }}>
                        <BrowseGrid label="Stations">
                            {item.stations.map(station => <BrowseCard
                                key={station.code} title={station.english} to={nodeHref("station", station.english)} heading="h4"
                                badge={<StationCaplet code={buildStationCodes(getTrainStation(station.code.split(" ")[0]) ?? [station]).join(" ")} />}
                            />)}
                        </BrowseGrid>
                    </Section>
                ))}
            </BrowseCategories> : (
                <VolumeTable
                    mode="train" origins={origins} dests={dests} self={both} scale={scale} state={{ ...volume, data: counts }}
                    controls={<>
                        <FormControl>
                            <InputLabel>From</InputLabel>
                            <Select value={from} label="From" onChange={e => setFrom(e.target.value)}>{options}</Select>
                        </FormControl>
                        <FormControl>
                            <InputLabel>To</InputLabel>
                            <Select value={to} label="To" onChange={e => setTo(e.target.value)}>{options}</Select>
                        </FormControl>
                    </>}
                />
            )}
        </ServicePage>
    );
}
