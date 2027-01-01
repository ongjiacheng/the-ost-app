import { useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Position } from "geojson";
import * as maplibre from "maplibre-gl";
import { useTrainCrowd } from "../../hooks/useTrainCrowd";
import { trainLines, trainLoadMap, trainThemeMap } from "../../lib/train/catalog";
import MapView from "../../maps/MapView";
import { addTrainLayers, fitMapBounds } from "../../maps/layers";
import { renderNodePopup, renderTrainPopup } from "../../maps/popups";
import { SINGAPORE_BOUNDS, useMapLibre } from "../../maps/useMapLibre";
import { useMapPopup } from "../../maps/useMapPopup";
import { useServiceVolumeMap } from "../../maps/useServiceVolumeMap";
import { useTrainAnimation } from "../../maps/useTrainAnimation";
import VolumeOverlay from "../volume/VolumeOverlay";
import type { TrainTrip } from "../../lib/train/types";
import { nodeHref, type Flow } from "../../lib/transport";
import type { VolumeMap } from "../../lib/volume/types";

const hide = ["network", "stations", "trains"];

type Props = {
    line?: string;
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: { id: string; start: number; stops: TrainTrip["stops"]; lineCode: string; name: string; run: number; }[];
    volume?: VolumeMap | null;
    target?: FeatureCollection | null;
    onSelect?: (id: string | null) => void;
    onFlow?: (flow: Flow) => void;
    lockFlow?: boolean;
};

export default function TrainMap({ line, network, tracks, trips, volume, target, onSelect, onFlow, lockFlow }: Props) {
    const navigate = useNavigate(), { palette } = useTheme();
    const crowd = useTrainCrowd(line ? [line] : Object.keys(trainLines), !volume);
    const zoomed = useRef(false), active = Boolean(volume);

    const { container, map, mode } = useMapLibre({
        onLoad: (instance, scheme) => {
            if (line) fitMapBounds(instance, network, 0);
            const color: maplibre.ExpressionSpecification = [
                "to-color",
                ["get", ["get", "lineCode"], ["literal", Object.fromEntries(Object.entries(trainThemeMap).map(([code, c]) => [code, c[scheme]]))]],
            ];
            instance.addSource("network", { type: "geojson", data: { type: "FeatureCollection", features: [] }, generateId: true });
            instance.addLayer({
                id: "network", type: "line", source: "network", filter: ["==", ["geometry-type"], "LineString"],
                layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 4 },
            });
            instance.addLayer({
                id: "stations", type: "circle", source: "network", filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 0, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 0, 4],
                    ],
                    "circle-stroke-color": [
                        "match", ["feature-state", "crowd"], "l", palette.success[scheme], "m", palette.warning[scheme],
                        "h", palette.error[scheme], palette.grey[scheme === "dark" ? 700 : 400],
                    ],
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[scheme === "dark" ? "white" : "black"], color,
                    ],
                    "circle-radius": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8],
                    ],
                },
            });
            addTrainLayers(instance, scheme);
        },
    });

    const color = useMemo<maplibre.ExpressionSpecification | undefined>(() => mode ? [
        "to-color",
        ["get", ["get", "lineCode"], ["literal", Object.fromEntries(Object.entries(trainThemeMap).map(([code, c]) => [code, c[mode]]))]],
    ] : undefined, [mode]);

    useServiceVolumeMap({
        map, ready: Boolean(map?.getStyle()?.sources?.network), mode, kind: "station", volume, hide,
        base: target ?? network, color, onSelect: id => onSelect?.(typeof id === "string" ? id : null),
    });

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network) return;
        map.removeFeatureState({ source: "network" });
        map.getSource<maplibre.GeoJSONSource>("network")?.setData(network);
    }, [map, network]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network || volume) return;
        for (const [id, { properties, geometry }] of network.features.entries()) {
            if (geometry.type === "Point" && properties) {
                map.setFeatureState({ source: "network", id }, { crowd: crowd[properties.code]?.CrowdLevel ?? "NA" });
            }
        }
    }, [map, network, crowd, volume]);

    useTrainAnimation(map, !active, trips, tracks);

    useEffect(() => {
        if (!map) return;
        if (active && target) { zoomed.current = true; fitMapBounds(map, target, 500); }
        else if (zoomed.current) {
            zoomed.current = false;
            if (line) fitMapBounds(map, network, 500); else map.fitBounds(SINGAPORE_BOUNDS, { padding: 20, duration: 500 });
        }
    }, [map, line, network, target, active]);

    useMapPopup(map, !active, {
        layers: ["trains", "stations"], highlight: "stations", target: "stations",
        render: (parts, { layer, properties: props }) => {
            if (layer.id === "trains") renderTrainPopup(parts, props);
            else {
                const level = crowd[props.code]?.CrowdLevel ?? "NA";
                parts.detail.textContent = level === "NA" ? "Crowd Unavailable" : `${trainLoadMap[level].label} Crowd`;
                renderNodePopup(parts, "station", props.stationCodes ?? "", props.name, parts.detail);
            }
            return layer.id === "stations";
        },
        click: ({ properties: props }) => { if (props.slug) navigate(nodeHref("station", props.slug)); },
    });

    return (
        <MapView containerRef={container}>
            {volume && onFlow && onSelect && (
                <VolumeOverlay volume={volume} onFlow={onFlow} onClear={() => onSelect(null)} lockFlow={lockFlow} />
            )}
        </MapView>
    );
}
