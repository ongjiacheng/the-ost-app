import { useBusMap, type BusMapOptions } from "../../../maps/beta/useBusMap";
import MapView from "../map/MapView";
import VolumeOverlay from "../volume/VolumeOverlay";

export default function BusMap(props: BusMapOptions) {
    const { container } = useBusMap(props);
    const { volume, onFlow, onSelect } = props;
    return <MapView containerRef={container}>
        {volume && onFlow && onSelect && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={() => onSelect(null)} />}
    </MapView>;
}
