import { usePageNavigate as useNavigate } from "../../hooks/beta/usePageNavigate";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Point } from "geojson";
import { nodeHref } from "../../lib/transport";
import { renderNodePopup } from "../popups";
import { useMapLibre } from "../useMapLibre";
import { useMapPopup } from "../useMapPopup";

export type BusIndexMapOptions = { stops: FeatureCollection<Point, { code: string; name: string }> };

export function useBusIndexMap({ stops }: BusIndexMapOptions) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map } = useMapLibre({
        dep: stops,
        onLoad: (map, mode) => {
            map.addSource("stops", { type: "geojson", data: stops, generateId: true });
            map.addLayer({
                id: "stops", type: "circle", source: "stops",
                paint: {
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"], "#A1D242",
                    ],
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 4, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 9, 5],
                    ],
                },
            });
            map.addLayer({
                id: "stops-hit-area", type: "circle", source: "stops",
                paint: { "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 6, 16, 12], "circle-opacity": 0 },
            });
        },
    });
    useMapPopup(map, true, {
        layers: ["stops-hit-area"], highlight: "stops-hit-area",
        render: (parts, { properties: props }) => {
            renderNodePopup(parts, "stop", props.code, props.name);
            return true;
        },
        click: hit => navigate(nodeHref("stop", hit.properties.code)),
    });
    return { container };
}
