import { useMemo } from "react";

import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";

import StationCaplet from "../caplet/StationCaplet";
import VolumeTable from "../volume/VolumeTable";
import { slugifyStation } from "../../lib/format";
import { getTrainLine, trainLines } from "../../lib/train";
import { getVolumeScale, groupTrainVolumes } from "../../lib/volume";

import type { VolumeStateType } from "../../hooks/useVolumeData";

export default function TrainVolume({
    from, to, onFrom, onTo, state,
}: {
    from: string;
    to: string;
    onFrom: (line: string) => void;
    onTo: (line: string) => void;
    state: VolumeStateType;
}) {
    const rows = (line: string) => line === "ALL"
        ? Object.keys(trainLines).map(id => ({
            key: id, id, code: id, name: (getTrainLine(id)?.line ?? id).replace(/ (?:MRT|LRT) Line$/, ""),
            to: `/train/${id.toLowerCase()}`, caplet: <StationCaplet code={id} />,
        }))
        : (getTrainLine(line)?.stations ?? []).map(station => {
            const id = station.code.split(" ")[0];
            return {
                key: station.code, id, code: id, name: station.english,
                to: `/station/${encodeURIComponent(slugifyStation(station.english))}`, caplet: <StationCaplet code={station.code} />,
            };
        });
    const origins = useMemo(() => rows(from), [from]);
    const dests = useMemo(() => rows(to), [to]);
    const data = useMemo(() => (state.data ? groupTrainVolumes(state.data, from, to) : undefined), [from, state.data, to]);
    const both = from === "ALL" && to === "ALL";
    const scale = getVolumeScale("train", state.day) * (both ? 50 : from === "ALL" || to === "ALL" ? 5 : 1);
    const options = [
        <MenuItem key="ALL" value="ALL">All</MenuItem>,
        ...Object.keys(trainLines).map(id => <MenuItem key={id} value={id}>{id}</MenuItem>),
    ];
    const controls = (
        <>
            <FormControl size="small">
                <InputLabel>From</InputLabel>
                <Select value={from} label="From" onChange={e => onFrom(e.target.value)}>{options}</Select>
            </FormControl>
            <FormControl size="small">
                <InputLabel>To</InputLabel>
                <Select value={to} label="To" onChange={e => onTo(e.target.value)}>{options}</Select>
            </FormControl>
        </>
    );
    return (
        <VolumeTable
            mode="train" origins={origins} dests={dests} self={both} scale={scale} controls={controls}
            state={{ ...state, data }}
        />
    );
}
