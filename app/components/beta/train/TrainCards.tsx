import { getTrainStation, stationCodes } from "../../../lib/beta/train/catalog";
import { nodeHref } from "../../../lib/transport";
import BrowseCard from "../browse/BrowseCard";
import BrowseGrid from "../browse/BrowseGrid";
import StationCaplet from "../caplet/StationCaplet";
import type { TrainStation } from "../../../lib/train/types";

export default function TrainCards({ stations, lrt }: { stations: TrainStation[]; lrt?: boolean }) {
    return (
        <BrowseGrid label={lrt ? "LRT stations" : "MRT stations"} width={240}>
            {stations.map(station => <BrowseCard
                key={station.code} title={station.english} to={nodeHref("station", station.english)} heading="h4"
                badge={<StationCaplet code={stationCodes(getTrainStation(station.code.split(" ")[0]) ?? [station]).join(" ")} />}
            />)}
        </BrowseGrid>
    );
}
