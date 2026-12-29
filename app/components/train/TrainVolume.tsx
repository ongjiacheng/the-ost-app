import { useMemo } from "react";

import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";

import StationCaplet from "../StationCaplet";
import VolumeTable from "../VolumeTable";
import { slugifyStation } from "../../lib/format";
import { trainLines } from "../../lib/train";
import { getDestTrainStations } from "../../lib/volume";

import type { VolumeStateType } from "../../hooks/useVolumeData";
import type { TrainStationType } from "../../types";

export default function TrainVolume({
    line, target, onTarget, stations, state,
}: {
    line: string;
    target: string;
    onTarget: (line: string) => void;
    stations: TrainStationType[];
    state: VolumeStateType;
}) {
    const origins = useMemo(() => stations.map(station => {
        const id = station.code.split(" ")[0];
        return {
            key: station.code, id, code: id, name: station.english,
            caplet: <StationCaplet code={station.code} to={`/station/${encodeURIComponent(slugifyStation(station.english))}`} />,
        };
    }), [stations]);
    const dests = useMemo(() => (target === line ? stations : getDestTrainStations(line, target)).map(station => {
        const id = station.code.split(" ")[0];
        return {
            key: station.code, id, code: id, name: station.english,
            caplet: <StationCaplet code={station.code} to={`/station/${encodeURIComponent(slugifyStation(station.english))}`} />,
        };
    }), [line, stations, target]);
    const controls = (
        <FormControl size="small">
            <InputLabel>To</InputLabel>
            <Select value={target} label="To" onChange={e => onTarget(e.target.value)}>
                <MenuItem value="ALL">All</MenuItem>
                {Object.keys(trainLines).map(id => <MenuItem key={id} value={id}>{id}</MenuItem>)}
            </Select>
        </FormControl>
    );
    return <VolumeTable mode="train" origins={origins} dests={dests} controls={controls} state={state} />;
}
