import { useStationMap, type StationMapOptions } from "../../../maps/beta/useStationMap";
import MapView from "../map/MapView";
import VolumeOverlay from "../volume/VolumeOverlay";

export default function StationMap(props: StationMapOptions) {
    const { container } = useStationMap(props);
    const { station, volume, onFlow, onClose } = props;
    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms `
        + station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    return <MapView containerRef={container} ariaLabel={label} unavailable={!station.coordinates}>
        {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
    </MapView>;
}
