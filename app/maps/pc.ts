import type { FeatureCollection } from "geojson";
import type * as maplibre from "maplibre-gl";
import type { Palette } from "@mui/material/styles";
import type { PCLink, PCPoint } from "../lib/pc/types";

export function addPCNetwork(map: maplibre.Map, network: FeatureCollection, color: string) {
    map.addSource("network", { type: "geojson", data: network });
    for (const [id, width] of [["network-lines", 4], ["network-hover", 5], ["network-hit-area", 10]] as const) {
        const layer: maplibre.LineLayerSpecification = {
            id, type: "line", source: "network", layout: { "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": color, "line-width": width,
                "line-offset": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 0, 12, -1, 18, -8],
                "line-opacity": id === "network-hit-area" ? 0 : 1,
            },
        };
        if (id === "network-hover") layer.filter = ["==", ["get", "id"], ""];
        map.addLayer(layer);
    }
    map.addImage("network-arrow", {
        width: 7, height: 7,
        data: new Uint8Array(
            [...["...#...", "....#..", ".....#.", "#######", ".....#.", "....#..", "...#..."].join("")]
                .flatMap(pixel => [255, 255, 255, pixel === "#" ? 255 : 0])
        ),
    });
    map.addLayer({
        id: "network-arrows", type: "symbol", source: "network",
        layout: {
            "symbol-placement": "line", "symbol-spacing": 160, "icon-image": "network-arrow",
            "icon-offset": [
                "interpolate", ["exponential", Math.SQRT2], ["zoom"],
                10, ["literal", [0, 0]], 12, ["literal", [0, -1]], 18, ["literal", [0, -8]],
            ],
            "icon-keep-upright": false, "icon-ignore-placement": true,
        },
        paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0, 22, 1] },
    });
}

export function addPCRoute(map: maplibre.Map, network: FeatureCollection, id: string, tracks: PCPoint[], linked: PCLink[], color: string) {
    map.addSource("network", { type: "geojson", data: network });
    map.addLayer({
        id: "network", type: "line", source: "network", filter: ["!=", ["get", "id"], id],
        layout: { "line-cap": "round", "line-join": "round" },
        paint: { "line-color": color, "line-width": 3, "line-opacity": 0.1 },
    });
    map.addSource("linked", {
        type: "geojson",
        data: {
            type: "FeatureCollection",
            features: linked.map(({ coordinates }) => ({
                type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates },
            })),
        },
    });
    map.addLayer({
        id: "linked", type: "line", source: "linked",
        paint: { "line-color": color, "line-width": 4, "line-opacity": 0.25 },
    });
    map.addSource("route", {
        type: "geojson",
        data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: tracks.map(point => point.coordinate) } },
    });
    map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 5 } });
}

export function addPCPoints(map: maplibre.Map, tracks: PCPoint[], palette: Palette, mode: "light" | "dark") {
    map.addSource("points", {
        type: "geojson",
        data: {
            type: "FeatureCollection",
            features: tracks.map((point, index) => ({
                type: "Feature" as const, id: index, properties: { time: point.time },
                geometry: { type: "Point" as const, coordinates: point.coordinate },
            })),
        },
    });
    map.addLayer({
        id: "current", type: "circle", source: "points", filter: ["==", ["id"], -1],
        paint: { "circle-color": palette.secondary.main, "circle-radius": 7, "circle-stroke-width": 1, "circle-stroke-color": palette.common.white },
    });
    map.addLayer({
        id: "points", type: "circle", source: "points",
        paint: {
            "circle-color": palette.common[mode === "dark" ? "white" : "black"],
            "circle-radius": ["case", ["boolean", ["feature-state", "hover"], false], 9, 6],
            "circle-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0],
        },
    });
}
