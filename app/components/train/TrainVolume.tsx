import { useMemo, useState } from "react";

import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Select from "@mui/material/Select";

import StationCaplet from "../StationCaplet";
import VolumeTable from "../VolumeTable";
import { lines } from "../../constants";
import { slugifyStation } from "../../lib/format";
import { getLineGroup } from "../../lib/stations";

import type { TrainStationType } from "../../types";

export default function TrainVolume({ line, stations }: { line: string; stations: TrainStationType[] }) {
    const [target, setTarget] = useState(line);
    const origins = useMemo(() => stations.map(station => ({
        key: station.code, code: station.code.split(" ")[0], name: station.english,
        caplet: <StationCaplet code={station.code} to={`/station/${encodeURIComponent(slugifyStation(station.english))}`} />,
    })), [stations]);
    const dests = useMemo(() => (target === line ? stations : getLineGroup(target)?.stations ?? []).map(station => ({
        key: station.code, code: station.code.split(" ")[0], name: station.english,
        caplet: <StationCaplet code={station.code} to={`/station/${encodeURIComponent(slugifyStation(station.english))}`} vertical />,
    })), [line, stations, target]);
    const controls = (
        <FormControl size="small">
            <InputLabel>To Line</InputLabel>
            <Select value={target} label="To Line" onChange={e => setTarget(e.target.value)}>
                {Object.keys(lines).map(id => <MenuItem key={id} value={id}>{id}</MenuItem>)}
            </Select>
        </FormControl>
    );
    return <VolumeTable mode="train" origins={origins} dests={dests} controls={controls} />;
}
