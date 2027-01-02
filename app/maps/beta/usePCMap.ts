import { useEffect, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import { LngLatBounds } from "maplibre-gl";
import { formatClock } from "../../lib/time";
import { addPCPoints, addPCRoute } from "../pc";
import { useMapLibre } from "../useMapLibre";
import { useMapPopup } from "../useMapPopup";
import type { PCLink, PCPoint } from "../../lib/pc/types";

export type PCMapOptions = {
    id: string; network: FeatureCollection; tracks: PCPoint[]; linked: PCLink[]; current: number; onPlay: (start: number) => void;
};

export function usePCMap({ id, network, tracks, linked, current, onPlay }: PCMapOptions) {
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
    return { container };
}
