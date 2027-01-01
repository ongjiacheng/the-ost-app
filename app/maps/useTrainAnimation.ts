import { useEffect } from "react";
import type { Position } from "geojson";
import type * as maplibre from "maplibre-gl";
import { buildTrainFeatures } from "../lib/geometry";

export function useTrainAnimation(
    map: maplibre.Map | null, enabled: boolean, trips: Parameters<typeof buildTrainFeatures>[0], tracks: Record<string, Position[]>
) {
    useEffect(() => {
        if (!enabled || !trips.length) return;
        const source = map?.getSource<maplibre.GeoJSONSource>("trains");
        if (!source) return;
        const update = () => source.setData({ type: "FeatureCollection", features: buildTrainFeatures(trips, tracks, Date.now() / 1000) });
        update();
        const timer = setInterval(update, 100);
        return () => clearInterval(timer);
    }, [map, enabled, trips, tracks]);
}
