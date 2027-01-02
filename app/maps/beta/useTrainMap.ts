import { usePageNavigate as useNavigate } from "../../hooks/beta/useUI";
import { useEffect, useMemo, useRef } from "react";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Position } from "geojson";
import * as maplibre from "maplibre-gl";
import { useTrainCrowd } from "../../hooks/useTrainCrowd";
import { trainLines, trainLoadMap, trainThemeMap } from "../../lib/train/catalog";
import { buildSuspendedTracks } from "../../lib/train/realtime";
import { addSuspendedLayers, addTrainLayers, fitMapBounds } from "../layers";
import { renderNodePopup, renderTrainPopup } from "../popups";
import { SINGAPORE_BOUNDS, useMapLibre } from "../useMapLibre";
import { useMapPopup } from "../useMapPopup";
import { useServiceVolumeMap } from "../useServiceVolumeMap";
import { useTrainAnimation } from "../useTrainAnimation";
import type { TrainTrip } from "../../lib/train/types";
import { nodeHref } from "../../lib/transport";
import type { VolumeMap } from "../../lib/volume/types";

const hide = ["network", "suspended-casing", "suspended", "stations", "trains"];

type TrainMapOptions = {
    line?: string;
    scope?: string[];
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: { id: string; start: number; stops: TrainTrip["stops"]; lineCode: string; name: string; run: number; }[];
    suspended?: Set<string>;
    volume?: VolumeMap | null;
    target?: FeatureCollection | null;
    onSelect?: (id: string | null) => void;
};

export function useTrainMap({ line, scope, network, tracks, trips, suspended, volume, target, onSelect }: TrainMapOptions) {
    const navigate = useNavigate(), { palette } = useTheme();
    const crowd = useTrainCrowd(line ? [line] : scope ?? Object.keys(trainLines), !volume);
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
            addSuspendedLayers(instance, palette);
            instance.addLayer({
                id: "stations", type: "circle", source: "network", filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 0, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 0, 4],
                    ],
                    "circle-stroke-color": [
                        "case", ["boolean", ["feature-state", "suspended"], false], palette.error[scheme],
                        ["match", ["feature-state", "crowd"], "l", palette.success[scheme], "m", palette.warning[scheme],
                            "h", palette.error[scheme], palette.grey[scheme === "dark" ? 700 : 400]],
                    ],
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[scheme === "dark" ? "white" : "black"],
                        ["boolean", ["feature-state", "suspended"], false], palette.background.paper, color,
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
        if (!map?.getStyle()?.sources?.suspended || volume) return;
        map.getSource<maplibre.GeoJSONSource>("suspended")?.setData(buildSuspendedTracks(tracks, suspended ?? new Set()));
    }, [map, tracks, suspended, volume]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network || volume) return;
        for (const [id, { properties, geometry }] of network.features.entries()) {
            if (geometry.type === "Point" && properties) {
                map.setFeatureState({ source: "network", id }, {
                    crowd: crowd[properties.code]?.CrowdLevel ?? "NA",
                    suspended: Boolean(suspended?.has(properties.code)),
                });
            }
        }
    }, [map, network, crowd, suspended, volume]);

    useTrainAnimation(map, !active, trips, tracks, suspended);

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
            else if (suspended?.has(props.code)) {
                parts.detail.textContent = "No train service";
                renderNodePopup(parts, "station", props.stationCodes ?? "", props.name, parts.detail);
            } else {
                const level = crowd[props.code]?.CrowdLevel ?? "NA";
                parts.detail.textContent = level === "NA" ? "Crowd unavailable" : `${trainLoadMap[level].label} crowd`;
                renderNodePopup(parts, "station", props.stationCodes ?? "", props.name, parts.detail);
            }
            return layer.id === "stations";
        },
        click: ({ properties: props }) => { if (props.slug) navigate(nodeHref("station", props.slug)); },
    });
    return container;
}
