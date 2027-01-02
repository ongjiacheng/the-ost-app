import { useMemo } from "react";
import { nodeHref } from "../../../lib/transport";
import StopCaplet from "../caplet/StopCaplet";
import VolumeTable from "../volume/VolumeTable";
import type { VolumeState } from "../../../hooks/beta/useVolumeData";
import type { BusCall } from "../../../lib/bus/types";

export default function BusVolume({ route, state }: { route: BusCall[]; state: VolumeState }) {
    const rows = useMemo(() => route.map(({ id, code, name }) => ({
        key: id, id, code, name, to: nodeHref("stop", code), caplet: <StopCaplet code={code} />,
    })), [route]);
    const origins = useMemo(() => rows.slice(0, -1), [rows]);
    const dests = useMemo(() => rows.slice(1), [rows]);
    return <VolumeTable mode="bus" origins={origins} dests={dests} directed state={state} />;
}
