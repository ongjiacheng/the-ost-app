import type { Palette } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import * as maplibre from "maplibre-gl";
import { addBusSymbols, addNodeSymbols, addTrainSymbols } from "./symbols";
import type { NodeKind } from "../lib/transport";
import type { VolumeMap } from "../lib/volume/types";

export function addBusLayers(map: maplibre.Map, palette: Palette, label: "service" | "type") {
    map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    addBusSymbols(map, [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled], label === "service" ? 68 : 48);
    map.addLayer({
        id: "buses", type: "symbol", source: "buses",
        layout: {
            "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
            "icon-image": "bus-{color}", "text-field": ["get", label], "text-size": 10, "text-offset": [0, -0.1],
        },
        paint: {
            "text-color": ["match", ["get", "color"],
                palette.success.main, palette.common.white, palette.error.main, palette.common.white, palette.common.black],
        },
    });
}

export function addSuspendedLayers(map: maplibre.Map, palette: Palette, before?: string) {
    map.addSource("suspended", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    map.addLayer({
        id: "suspended-casing", type: "line", source: "suspended",
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": palette.background.paper, "line-width": 7 },
    }, before);
    map.addLayer({
        id: "suspended", type: "line", source: "suspended",
        layout: { "line-cap": "butt", "line-join": "round" },
        paint: { "line-color": palette.error.main, "line-width": 4.5, "line-dasharray": [2, 2] },
    }, before);
}

export function addTrainLayers(map: maplibre.Map, mode: "light" | "dark") {
    map.addSource("trains", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    addTrainSymbols(map, mode);
    map.addLayer({
        id: "trains", type: "symbol", source: "trains",
        layout: {
            "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "train-{lineCode}",
            "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport",
        },
    });
}

export function addNodeLayers(map: maplibre.Map, network: FeatureCollection, color: string, before?: string) {
    const kinds: NodeKind[] = before ? ["station", "stop"] : ["stop", "station"];
    for (const key of kinds) {
        const id = `${key}s`, features = network.features.filter(f => f.properties?.[key] != null);
        addNodeSymbols(map, features, key, color);
        map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
            id, type: "symbol", source: id,
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": `${key}-{${key}}`,
                "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0],
            },
        }, before);
    }
}

export function fitMapBounds(map: maplibre.Map, collection: FeatureCollection, duration: number) {
    const bounds = new maplibre.LngLatBounds();
    for (const { geometry } of collection.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
    if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 32, duration });
}

export function setLayerVisibility(map: maplibre.Map, ids: string[], visible: boolean) {
    for (const id of ids) if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", visible ? "visible" : "none");
}

export function addVolumeLayers(map: maplibre.Map, palette: Palette, generateId = true) {
    map.addSource("vol-nodes", { type: "geojson", data: { type: "FeatureCollection", features: [] }, generateId });
    map.addLayer({
        id: "vol-selected", type: "circle", source: "vol-nodes",
        filter: ["any", ["==", ["get", "selected"], true], ["==", ["get", "focused"], true]],
        layout: { visibility: "none" },
        paint: {
            "circle-color": palette.primary.main, "circle-opacity": 0.25,
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 14, 16, 20],
        },
    });
    map.addLayer({
        id: "vol-nodes", type: "circle", source: "vol-nodes", layout: { visibility: "none" },
        paint: {
            "circle-color": palette.text.disabled,
            "circle-radius": ["interpolate", ["linear"], ["zoom"],
                10, ["case", ["get", "selected"], 9, ["get", "focused"], 8, ["boolean", ["feature-state", "hover"], false], 8,
                    ["+", 4, ["*", ["get", "ratio"], 5]]],
                16, ["case", ["get", "selected"], 14, ["get", "focused"], 12, ["boolean", ["feature-state", "hover"], false], 12,
                    ["+", 6, ["*", ["get", "ratio"], 8]]],
            ],
            "circle-stroke-width": ["case", ["any", ["get", "selected"], ["get", "focused"]], 3, 1.5],
            "circle-stroke-color": palette.background.paper,
        },
    });
}

export function setVolumeNodes(map: maplibre.Map, volume: VolumeMap, focus?: string | null) {
    const points = volume.nodes.filter(node => node.coordinates.length === 2);
    map.removeFeatureState({ source: "vol-nodes" });
    map.getSource<maplibre.GeoJSONSource>("vol-nodes")?.setData({
        type: "FeatureCollection",
        features: points.map(node => ({
            type: "Feature", ...(typeof node.id === "number" && { id: node.id }), geometry: { type: "Point", coordinates: node.coordinates },
            properties: {
                id: node.id, code: node.code, codes: node.codes ?? node.code, name: node.name, boardings: node.boardings, alightings: node.alightings,
                value: node.value, ratio: node.id === volume.selected ? 1 : node.value / volume.maxNode,
                share: node.share ?? -1, selected: node.id === volume.selected, focused: node.code === focus,
            },
        })),
    });
    return points;
}

export function getVolumeColor(
    palette: Palette, mode: "light" | "dark", scale?: number | [number, number, number]
): maplibre.ExpressionSpecification {
    const prop = scale ? "value" : "pct", stops = Array.isArray(scale) ? scale : scale ? [2 * scale, 10 * scale, 50 * scale] : [33, 67, 100];
    return [
        "case", ["<=", ["get", prop], 0], palette.grey[mode === "dark" ? 700 : 400],
        ["interpolate", ["linear"], ["get", prop], 0, palette.info.main,
            stops[0], palette.success.main, stops[1], palette.warning.main, stops[2], palette.error.main],
    ];
}
