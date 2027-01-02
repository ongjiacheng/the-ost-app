import { useEffect, useMemo, useRef } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Position } from "geojson";
import * as maplibre from "maplibre-gl";
import { useTrainCrowd } from "../hooks/useTrain";
import { buildSuspendedTracks, lightTrainLines, trainLines, trainLoadMap, trainThemeMap, type TrainTrip } from "../lib/train";
import { nodeHref } from "../lib/transport";
import type { VolumeMap } from "../lib/volume";
import { addNodeLayers, addSuspendedLayers, addTrainLayers } from "./layers";
import { renderNodePopup, renderTrainPopup, useMapPopup } from "./popups";
import { SINGAPORE_BOUNDS, useMapLibre, useNodeMap, useTrainAnimation } from "./useMapLibre";
import { useNodeVolumeMap, useServiceVolumeMap } from "./useVolumeMap";

const trainHide = ["network", "suspended-casing", "suspended", "stations", "trains"];
const stationHide = ["suspended-casing", "suspended", "exits", "stops", "stations", "platforms", "trains"];
const stationDim = { id: "network", base: 0.82 };

export function useStationMap({ station, network, tracks, runs, suspended, volume, focus }: {
    station: {
        name: string; codes: string[]; coordinates?: Position;
        platformGroups: { coordinates: Position; labels: { lineCode: string; label: string }[] }[];
    };
    network: FeatureCollection; tracks: Record<string, Position[]>;
    runs: { start: number; run: number; name: string; stops: TrainTrip["stops"]; lineCode: string }[];
    suspended?: Set<string>; volume?: VolumeMap | null; focus?: string | null;
}) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map, mode, source } = useNodeMap(station.name, station.coordinates, network, (map, mode) => {
        const colors = Object.fromEntries(Object.entries(trainThemeMap).map(([code, value]) => [code, value[mode]]));
        map.addLayer({
            id: "network", type: "line", source: "network",
            paint: {
                "line-color": ["to-color", ["get", ["get", "lineCode"], ["literal", colors]], palette.primary.main],
                "line-width": 4, "line-opacity": 0.82,
            },
        });
        addSuspendedLayers(map, palette);
        const ctx = new OffscreenCanvas(36, 36).getContext("2d")!;
        ctx.fillStyle = "#F8D45E";
        ctx.beginPath();
        ctx.roundRect(0, 0, 36, 36, 8);
        ctx.fill();
        map.addImage("exit", ctx.getImageData(0, 0, 36, 36), { pixelRatio: 2 });
        map.addSource("exits", {
            type: "geojson", data: { type: "FeatureCollection", features: network.features.filter(f => f.properties?.exit != null) },
        });
        map.addLayer({
            id: "exits", type: "symbol", source: "exits", paint: { "text-color": palette.common.black },
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                "icon-image": "exit", "text-field": ["get", "exit"], "text-size": 10,
            },
        });
        addNodeLayers(map, network, palette.primary.main);
        map.addSource("platforms", {
            type: "geojson",
            data: {
                type: "FeatureCollection",
                features: station.platformGroups.map(({ coordinates, labels }, index) => {
                    const badge = new OffscreenCanvas(labels.length * 40 - 4, 36).getContext("2d")!;
                    badge.font = "20px sans-serif";
                    badge.textAlign = "center";
                    badge.textBaseline = "middle";
                    labels.forEach(({ lineCode: prefix, label }, i) => {
                        const x = i * 40 + 18;
                        badge.beginPath();
                        badge.arc(x, 18, 18, 0, 2 * Math.PI);
                        badge.fillStyle = trainThemeMap[prefix]?.light ?? palette.primary.main;
                        badge.fill();
                        badge.fillStyle = lightTrainLines.has(prefix) ? palette.common.black : palette.common.white;
                        badge.fillText(label, x, 18, 30);
                    });
                    map.addImage(`platform-${index}`, badge.getImageData(0, 0, badge.canvas.width, 36), { pixelRatio: 2 });
                    return {
                        type: "Feature" as const, geometry: { type: "Point" as const, coordinates },
                        properties: { index, station: true, stationCodes: station.codes.join(" "), name: station.name },
                    };
                }),
            },
        });
        map.addLayer({
            id: "platforms", type: "symbol", source: "platforms",
            layout: { "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "platform-{index}" },
        });
        addTrainLayers(map, mode);
        return "trains";
    });
    useMapPopup(map, Boolean(source) && !volume, {
        layers: ["trains", "platforms", "stops", "stations"],
        render: (parts, { layer, properties: props }) => {
            if (layer.id === "trains") renderTrainPopup(parts, props);
            else renderNodePopup(parts, props.stop ? "stop" : "station", props.stop ?? props.stationCodes, props.name);
            return Boolean(props.stop || props.slug);
        },
        click: ({ properties: props }) => {
            if (props.stop) navigate(nodeHref("stop", props.stop));
            else if (props.slug) navigate(nodeHref("station", props.slug));
        },
    });
    useNodeVolumeMap({
        map, ready: Boolean(source), mode, kind: "station", center: station.coordinates,
        volume, focus, hide: stationHide, dim: stationDim, maxZoom: 14,
    });
    useEffect(() => {
        if (!map?.getStyle()?.sources?.suspended || volume) return;
        map.getSource<maplibre.GeoJSONSource>("suspended")?.setData(buildSuspendedTracks(tracks, suspended ?? new Set()));
    }, [map, tracks, suspended, volume]);
    useTrainAnimation(map, Boolean(source) && !volume, runs, tracks, suspended);
    return container;
}

export function useTrainMap({ line, scope, network, tracks, trips, suspended, volume, target, onSelect }: {
    line?: string; scope?: string[]; network: FeatureCollection; tracks: Record<string, Position[]>;
    trips: { id: string; start: number; stops: TrainTrip["stops"]; lineCode: string; name: string; run: number; }[];
    suspended?: Set<string>; volume?: VolumeMap | null; target?: FeatureCollection | null; onSelect?: (id: string | null) => void;
}) {
    const navigate = useNavigate(), { palette } = useTheme();
    const crowd = useTrainCrowd(line ? [line] : scope ?? Object.keys(trainLines), !volume);
    const zoomed = useRef(false), active = Boolean(volume);
    const fit = (target: maplibre.Map, collection: FeatureCollection, duration: number) => {
        const bounds = new maplibre.LngLatBounds();
        for (const { geometry } of collection.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
        if (!bounds.isEmpty()) target.fitBounds(bounds, { padding: 32, duration });
    };
    const { container, map, mode } = useMapLibre({
        onLoad: (instance, scheme) => {
            if (line) fit(instance, network, 0);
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
        map, ready: Boolean(map?.getStyle()?.sources?.network), mode, kind: "station", volume, hide: trainHide,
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
                    crowd: crowd[properties.code]?.CrowdLevel ?? "NA", suspended: Boolean(suspended?.has(properties.code)),
                });
            }
        }
    }, [map, network, crowd, suspended, volume]);
    useTrainAnimation(map, !active, trips, tracks, suspended);
    useEffect(() => {
        if (!map) return;
        if (active && target) { zoomed.current = true; fit(map, target, 500); }
        else if (zoomed.current) {
            zoomed.current = false;
            if (line) fit(map, network, 500); else map.fitBounds(SINGAPORE_BOUNDS, { padding: 20, duration: 500 });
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
