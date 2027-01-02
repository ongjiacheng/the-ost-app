import { useEffect, useMemo } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import { LngLatBounds, type GeoJSONSource, type LineLayerSpecification } from "maplibre-gl";
import { pcHref, type PCLink, type PCPoint, type PCState } from "../lib/pc";
import { formatClock } from "../lib/time";
import type { ThemeColors } from "../lib/transport";
import { useMapLibre } from "./useMapLibre";
import { useMapPopup } from "./popups";

export function useCycleMap(network?: FeatureCollection, color?: ThemeColors) {
    const navigate = useNavigate(), { palette } = useTheme(), ready = Boolean(network);
    const { container, map, mode } = useMapLibre({
        dep: ready, disabled: !ready,
        onLoad: (map, scheme) => {
            if (!network) return;
            map.addSource("network", { type: "geojson", data: network });
            for (const [id, width] of [["network-lines", 4], ["network-hover", 5], ["network-hit-area", 10]] as const) {
                const layer: LineLayerSpecification = {
                    id, type: "line", source: "network", layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                        "line-color": color?.[scheme] ?? palette.primary.main, "line-width": width,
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
        },
    });
    const stroke = (mode && color?.[mode]) ?? palette.primary.main;
    useEffect(() => {
        if (!network || !map?.getStyle()?.sources?.network) return;
        map.getSource<GeoJSONSource>("network")?.setData(network);
        for (const id of ["network-lines", "network-hover"]) map.setPaintProperty(id, "line-color", stroke);
    }, [map, network, stroke]);
    useMapPopup(map, true, {
        layers: ["network-hit-area"],
        hover: (map, hit) => {
            const id = hit?.properties.id ?? "", filter = map.getFilter("network-hover");
            if (!Array.isArray(filter) || filter[2] !== id) map.setFilter("network-hover", ["==", ["get", "id"], id]);
        },
        render: ({ content }, { properties }) => {
            content.textContent = `${properties.title} (${properties.bound})`;
            return typeof properties.id === "string";
        },
        click: ({ properties: { id, bound } }, point) => {
            if (typeof id === "string") navigate(pcHref(id), {
                state: { position: [point.lng, point.lat], bound, autoplay: true } satisfies PCState,
            });
        },
    });
    return container;
}

export function usePCMap({ id, network, tracks, linked, current, onPlay }: {
    id: string; network: FeatureCollection; tracks: PCPoint[]; linked: PCLink[]; current: number; onPlay: (start: number) => void;
}) {
    const { palette } = useTheme();
    const bounds = useMemo(() => tracks.reduce((box, point) => box.extend(point.coordinate), new LngLatBounds()), [tracks]);
    const { container, map, ref } = useMapLibre({
        bounds, disabled: !tracks.length, dep: tracks,
        onLoad: (map, mode) => {
            const color = palette.primary.main;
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
            map.addLayer({ id: "linked", type: "line", source: "linked", paint: { "line-color": color, "line-width": 4, "line-opacity": 0.25 } });
            map.addSource("route", {
                type: "geojson",
                data: { type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: tracks.map(point => point.coordinate) } },
            });
            map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 5 } });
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
                paint: {
                    "circle-color": palette.secondary.main, "circle-radius": 7,
                    "circle-stroke-width": 1, "circle-stroke-color": palette.common.white,
                },
            });
            map.addLayer({
                id: "points", type: "circle", source: "points",
                paint: {
                    "circle-color": palette.common[mode === "dark" ? "white" : "black"],
                    "circle-radius": ["case", ["boolean", ["feature-state", "hover"], false], 9, 6],
                    "circle-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0],
                },
            });
        },
    });
    useMapPopup(map, true, {
        layers: ["points"], highlight: "points",
        render: ({ content }, hit) => { content.textContent = formatClock(hit.properties.time); return true; },
        click: hit => onPlay(hit.properties.time),
    });
    useEffect(() => { if (map && ref.current === map) map.setFilter("current", ["==", ["id"], current]); }, [map, ref, current]);
    return container;
}
