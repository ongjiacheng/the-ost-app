import { useMemo } from "react";

import StationCaplet from "../StationCaplet";
import VolumeTable from "../VolumeTable";

import type { TrainStationType } from "../../types";

export default function TrainVolume({ stations }: { stations: TrainStationType[] }) {
    const origins = useMemo(() => stations.map(station => ({
        key: station.code, code: station.code.split(" ")[0], name: station.english, caplet: <StationCaplet code={station.code} />,
    })), [stations]);
    return <VolumeTable mode="train" origins={origins} />;
}
