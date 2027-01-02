import { useStopMap, type StopMapOptions } from "../../../maps/beta/useStopMap";
import MapView from "../map/MapView";
import VolumeOverlay from "../volume/VolumeOverlay";

export default function StopMap(props: StopMapOptions) {
    const { container } = useStopMap(props);
    const { stop, volume, onFlow, onClose } = props;
    return <MapView containerRef={container} unavailable={!stop.coordinates}>
        {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
    </MapView>;
}
