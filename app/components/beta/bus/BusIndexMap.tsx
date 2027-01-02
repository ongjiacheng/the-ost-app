import { useBusIndexMap, type BusIndexMapOptions } from "../../../maps/beta/useBusIndexMap";
import MapView from "../map/MapView";

export default function BusIndexMap(props: BusIndexMapOptions) {
    const { container } = useBusIndexMap(props);
    return <MapView containerRef={container} ariaLabel="Explore bus stops" overview />;
}
