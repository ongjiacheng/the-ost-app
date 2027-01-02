import { useTrainMap, type TrainMapOptions } from "../../../maps/beta/useTrainMap";
import MapView from "../map/MapView";
import VolumeOverlay from "../volume/VolumeOverlay";

export default function TrainMap(props: TrainMapOptions) {
    const { container } = useTrainMap(props);
    const { volume, onFlow, onSelect, lockFlow } = props;
    return <MapView containerRef={container} ariaLabel="Stations and scheduled train positions" overview>
        {volume && onFlow && onSelect && (
            <VolumeOverlay volume={volume} onFlow={onFlow} onClear={() => onSelect(null)} lockFlow={lockFlow} />
        )}
    </MapView>;
}
