import { usePCMap, type PCMapOptions } from "../../../maps/beta/usePCMap";
import MapView from "../map/MapView";

export default function PCMap(props: PCMapOptions) {
    const { container } = usePCMap(props);
    return <MapView containerRef={container} />;
}
