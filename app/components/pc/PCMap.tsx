import { useEffect, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import { LngLatBounds } from "maplibre-gl";
import { formatClock } from "../../lib/time";
import MapView from "../../maps/MapView";
import { addPCPoints, addPCRoute } from "../../maps/pc";
import { useMapLibre } from "../../maps/useMapLibre";
import { useMapPopup } from "../../maps/useMapPopup";
import type { PCLink, PCPoint } from "../../lib/pc/types";

type Props = {
    id: string; network: FeatureCollection; tracks: PCPoint[]; linked: PCLink[]; current: number; onPlay: (start: number) => void;
};

export default function PCMap({ id, network, tracks, linked, current, onPlay }: Props) {
    const { palette } = useTheme();
    const bounds = useMemo(() => tracks.reduce((box, point) => box.extend(point.coordinate), new LngLatBounds()), [tracks]);
    const { container, map, ref } = useMapLibre({
        bounds, disabled: !tracks.length, dep: tracks,
        onLoad: (map, mode) => {
            addPCRoute(map, network, id, tracks, linked, palette.primary.main);
            addPCPoints(map, tracks, palette, mode);
        },
    });
    useMapPopup(map, true, {
        layers: ["points"], highlight: "points",
        render: ({ content }, hit) => { content.textContent = formatClock(hit.properties.time); return true; },
        click: hit => onPlay(hit.properties.time),
    });
    useEffect(() => {
        if (map && ref.current === map) map.setFilter("current", ["==", ["id"], current]);
    }, [map, ref, current]);
    return <MapView containerRef={container} sx={{ flex: { md: 1 } }} />;
}
