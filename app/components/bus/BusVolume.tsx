import { useMemo } from "react";

import StopCaplet from "../StopCaplet";
import VolumeTable from "../volume/VolumeTable";

import type { VolumeStateType } from "../../hooks/useVolumeData";
import type { BusStopType } from "../../types";

export default function BusVolume({ route, state }: { route: BusStopType[]; state: VolumeStateType }) {
    const rows = useMemo(() => route.map((stop, i) => ({
        key: stop.StopSequence, id: i, code: stop.BusStopCode, name: stop.BusStopName,
        caplet: <StopCaplet code={stop.BusStopCode} to={`/stop/${encodeURIComponent(stop.BusStopCode)}`} />,
    })), [route]);
    const origins = useMemo(() => rows.slice(0, -1), [rows]);
    const dests = useMemo(() => rows.slice(1), [rows]);
    return <VolumeTable mode="bus" origins={origins} dests={dests} directed state={state} />;
}
