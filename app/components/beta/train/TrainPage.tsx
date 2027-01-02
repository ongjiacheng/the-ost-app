import { useMemo } from "react";
import { FormControl, InputLabel, MenuItem, Select, Typography } from "@mui/material";
import { useTrainBrowse, useTrainService } from "../../../hooks/beta/useTrain";
import type { VolumeState } from "../../../hooks/useVolumeData";
import { getTrainLine, getTrainStation, stationCodes, trainLines } from "../../../lib/train/catalog";
import { nodeHref, serviceHref } from "../../../lib/transport";
import { getVolumeScale } from "../../../lib/volume/counts";
import { groupTrainVolumes } from "../../../lib/volume/train";
import { useTrainMap, type TrainMapOptions } from "../../../maps/beta/useTrainMap";
import { BrowseCard, BrowseCategories, BrowseGrid } from "../shared/Browse";
import { StationCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import Section from "../shared/Section";
import ServicePage from "../shared/ServicePage";
import VolumeTable from "../volume/VolumeTable";
import type { loadTrain } from "../../../server/beta/services.server";

function TrainMap(props: TrainMapOptions) {
    const { container } = useTrainMap(props);
    return <MapView
        containerRef={container} ariaLabel="Stations and scheduled train positions" overview
        volume={props.volume} onFlow={props.onFlow} onClear={() => props.onSelect?.(null)} lockFlow={props.lockFlow}
    />;
}

function TrainVolume({ from, to, onFrom, onTo, state }: {
    from: string; to: string; onFrom: (line: string) => void; onTo: (line: string) => void; state: VolumeState;
}) {
    const rows = (line: string) => line === "ALL"
        ? Object.keys(trainLines).map(id => ({
            key: id, id, code: id, name: (getTrainLine(id)?.line ?? id).replace(/ (?:MRT|LRT) Line$/, ""),
            to: serviceHref({ mode: "train", code: id }), caplet: <StationCaplet code={id} />,
        }))
        : (getTrainLine(line)?.stations ?? []).map(station => {
            const id = station.code.split(" ")[0];
            return {
                key: station.code, id, code: id, name: station.english,
                to: nodeHref("station", station.english), caplet: <StationCaplet code={station.code} />,
            };
        });
    const origins = useMemo(() => rows(from), [from]), dests = useMemo(() => rows(to), [to]);
    const data = useMemo(() => (state.data ? groupTrainVolumes(state.data, from, to) : undefined), [from, state.data, to]);
    const both = from === "ALL" && to === "ALL";
    const scale = getVolumeScale("train", state.day) * (both ? 50 : from === "ALL" || to === "ALL" ? 5 : 1);
    const options = [
        <MenuItem key="ALL" value="ALL">All</MenuItem>,
        ...Object.keys(trainLines).map(id => <MenuItem key={id} value={id}>{id}</MenuItem>),
    ];
    return (
        <VolumeTable
            mode="train" origins={origins} dests={dests} self={both} scale={scale} state={{ ...state, data }}
            controls={<>
                <FormControl size="small">
                    <InputLabel>From</InputLabel>
                    <Select value={from} label="From" onChange={e => onFrom(e.target.value)}>{options}</Select>
                </FormControl>
                <FormControl size="small">
                    <InputLabel>To</InputLabel>
                    <Select value={to} label="To" onChange={e => onTo(e.target.value)}>{options}</Select>
                </FormControl>
            </>}
        />
    );
}

type Props = { mode: "mrt" | "lrt"; data: Awaited<ReturnType<typeof loadTrain>> };

export default function TrainPage({ mode, data }: Props) {
    const { line } = data, lrt = mode === "lrt", label = lrt ? "LRT" : "MRT", group = line ? getTrainLine(line) : undefined;
    const { search, setSearch, groups, scope, select } = useTrainBrowse(lrt, line);
    const { view, pick, volume, browsing, overlay, target, lock, change, setFrom, setTo } = useTrainService(data, scope);
    return (
        <ServicePage
            mode="train" view={view} onChange={change}
            map={<Section title={`Explore ${label} Stations`}>
                <TrainMap
                    {...browsing} scope={scope} volume={overlay} target={target} onSelect={volume.setSelected}
                    onFlow={volume.setFlow} lockFlow={lock}
                />
            </Section>}
            info={<BrowseCategories
                label={`${label} line`} value={line ?? "all"} search={search} placeholder="Search station names or codes"
                onSearch={setSearch} onChange={select} options={[
                    { value: "all", label: "All" },
                    ...scope.map(id => ({ value: id, label: getTrainLine(id)?.line ?? id })),
                ]}
            >
                {!groups.length && <Typography role="status" sx={{ py: 3 }}>No matching stations.</Typography>}
                {groups.map(item => (
                    <Section title={item.line} key={item.line} level="h3" sx={{ mt: 3 }}>
                        <BrowseGrid label={lrt ? "LRT stations" : "MRT stations"} width={240}>
                            {item.stations.map(station => <BrowseCard
                                key={station.code} title={station.english} to={nodeHref("station", station.english)} heading="h4"
                                badge={<StationCaplet code={stationCodes(getTrainStation(station.code.split(" ")[0]) ?? [station]).join(" ")} />}
                            />)}
                        </BrowseGrid>
                    </Section>
                ))}
            </BrowseCategories>}
            volume={<TrainVolume from={pick.from} to={pick.to} state={volume} onFrom={setFrom} onTo={setTo} />}
        >
            <Header
                breadcrumbs={line
                    ? [{ label: "Home", to: "/" }, { label, to: lrt ? "/lrt" : "/mrt" }, { label: line }]
                    : [{ label: "Home", to: "/" }, { label }]}
                badge={line && <StationCaplet code={line} large />} title={group ? group.line.replace(lrt ? " Line" : " MRT", "") : label}
                description="Select a station on the map, follow scheduled train positions, or browse the station list below."
            />
        </ServicePage>
    );
}
