import { useCycleMap, type CycleMapOptions } from "../../../maps/beta/useCycleMap";
import MapView from "../map/MapView";

export default function CycleMap(props: CycleMapOptions) {
    const { container } = useCycleMap(props);
    return <MapView containerRef={container} ariaLabel="Park Connector network map" overview />;
}
