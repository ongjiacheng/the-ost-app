import { useMemo } from "react";

import StopCaplet from "../StopCaplet";
import VolumeTable from "../VolumeTable";

import type { BusStopType } from "../../types";

export default function BusVolume({ route }: { route: BusStopType[] }) {
    const rows = useMemo(() => route.map(stop => ({
        key: stop.StopSequence, code: stop.BusStopCode, name: stop.BusStopName,
        caplet: <StopCaplet code={stop.BusStopCode} to={`/stop/${encodeURIComponent(stop.BusStopCode)}`} />,
    })), [route]);
    const origins = useMemo(() => rows.slice(0, -1), [rows]);
    const dests = useMemo(() => rows.slice(1), [rows]);
    return <VolumeTable mode="bus" origins={origins} dests={dests} directed />;
}
