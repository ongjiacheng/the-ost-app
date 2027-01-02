import type { Palette } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import type * as maplibre from "maplibre-gl";
import { buildCaplets, common, stopColors, type NodeKind } from "../lib/transport";
import { trainLines, trainThemeMap } from "../lib/train";
import type { VolumeMap } from "../lib/volume";

export function addBusLayers(map: maplibre.Map, palette: Palette, label: "service" | "type") {
    map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    const width = label === "service" ? 68 : 48, ctx = new OffscreenCanvas(width, 32).getContext("2d")!;
    for (const color of [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]) {
        if (map.hasImage(`bus-${color}`)) continue;
        ctx.clearRect(0, 0, width, 32);
        ctx.beginPath();
        ctx.roundRect(1, 1, width - 2, 30, 8);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = common.white;
        ctx.lineWidth = 2;
        ctx.stroke();
        map.addImage(`bus-${color}`, ctx.getImageData(0, 0, width, 32), { pixelRatio: 2 });
    }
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
    const ctx = new OffscreenCanvas(56, 56).getContext("2d")!, half = 15 * Math.tan(20 * Math.PI / 180);
    ctx.setTransform(2, 0, 0, 2, 28, 28);
    ctx.strokeStyle = common.white;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(half, 5);
    ctx.lineTo(-half, 5);
    ctx.closePath();
    for (const { prefixes: [code] } of Object.values(trainLines)) {
        if (map.hasImage(`train-${code}`)) continue;
        ctx.clearRect(-14, -14, 28, 28);
        ctx.fillStyle = trainThemeMap[code][mode];
        ctx.fill();
        ctx.stroke();
        map.addImage(`train-${code}`, ctx.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
    }
    map.addLayer({
        id: "trains", type: "symbol", source: "trains",
        layout: {
            "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "train-{lineCode}",
            "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport",
        },
    });
}

export function addNodeLayers(map: maplibre.Map, network: FeatureCollection, fallback: string, before?: string) {
    const kinds: NodeKind[] = before ? ["station", "stop"] : ["stop", "station"];
    const ctx = new OffscreenCanvas(150, 60).getContext("2d")!;
    ctx.font = "700 40px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const key of kinds) {
        const id = `${key}s`, features = network.features.filter(f => f.properties?.[key] != null);
        for (const { properties } of features) {
            const code = properties?.[key];
            if (code == null || map.hasImage(`${key}-${code}`)) continue;
            const { label, bgcolor, color } = key === "stop" ? { label: String(code), ...stopColors } : buildCaplets(String(code))[0];
            ctx.clearRect(0, 0, 150, 60);
            ctx.beginPath();
            ctx.roundRect(0, 0, 150, 60, key === "stop" ? 16 : { x: 15, y: 30 });
            ctx.fillStyle = bgcolor ?? fallback;
            ctx.fill();
            ctx.fillStyle = color;
            ctx.fillText(label, 75, 30, 134);
            map.addImage(`${key}-${code}`, ctx.getImageData(0, 0, 150, 60), { pixelRatio: 4 });
        }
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
