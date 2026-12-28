import { useEffect, useEffectEvent, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { useMapLibre } from "../../hooks/useMapLibre";

import type { FeatureCollection } from "geojson";
import type { PCTrackType } from "../../types";

export type TrackMapProps = {
    id: string;
    network: FeatureCollection;
    tracks: PCTrackType["direction"][number]["tracks"];
    linked: { coordinates: [number, number][] }[];
    current: number;
    onPlay: (start: number) => void;
};

export default function TrackMap({ id, network, tracks, linked, current, onPlay }: TrackMapProps) {
    const { palette } = useTheme();
    const bounds = useMemo(() => {
        const b = new maplibre.LngLatBounds();
        tracks.forEach(point => b.extend(point.coordinate));
        return b;
    }, [tracks]);

    const highlight = useEffectEvent((map: maplibre.Map) => {
        if (!map.getLayer("current")) return;
        map.setFilter("current", ["==", ["id"], current]);
    });

    const { container, map, mapRef, colorMode } = useMapLibre({
        bounds,
        disabled: !tracks.length,
        dep: tracks,
    });

    useEffect(() => {
        if (!map || mapRef.current !== map || !colorMode) return;
        map.addSource("network", { type: "geojson", data: network });
        map.addLayer({
            id: "network",
            type: "line",
            source: "network",
            filter: ["!=", ["get", "id"], id],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": palette.primary.main, "line-width": 3, "line-opacity": 0.1 },
        });
        map.addSource("linked", {
            type: "geojson",
            data: {
                type: "FeatureCollection",
                features: linked.map(({ coordinates }) => ({
                    type: "Feature" as const,
                    properties: {},
                    geometry: { type: "LineString" as const, coordinates },
                })),
            },
        });
        map.addLayer({ id: "linked", type: "line", source: "linked", paint: { "line-color": palette.primary.main, "line-width": 4, "line-opacity": 0.25 } });
        map.addSource("route", {
            type: "geojson",
            data: {
                type: "Feature",
                properties: {},
                geometry: { type: "LineString", coordinates: tracks.map(point => point.coordinate) },
            },
        });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": palette.primary.main, "line-width": 5 } });
        map.addSource("points", {
            type: "geojson",
            data: {
                type: "FeatureCollection",
                features: tracks.map((point, index) => ({
                    type: "Feature" as const,
                    id: index,
                    properties: { time: point.time },
                    geometry: { type: "Point" as const, coordinates: point.coordinate },
                })),
            },
        });
        map.addLayer({
            id: "current",
            type: "circle",
            source: "points",
            filter: ["==", ["id"], -1],
            paint: { "circle-color": palette.secondary.main, "circle-radius": 7, "circle-stroke-width": 1, "circle-stroke-color": "#FFFFFF" },
        });
        map.addLayer({
            id: "points",
            type: "circle",
            source: "points",
            paint: {
                "circle-color": palette.common[colorMode === "dark" ? "white" : "black"],
                "circle-radius": ["case", ["boolean", ["feature-state", "hover"], false], 9, 6],
                "circle-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0],
            },
        });
        highlight(map);
        return () => {
            ["points", "current", "route", "linked", "network"].forEach(layer => { if (map.getLayer(layer)) map.removeLayer(layer); });
            ["points", "route", "linked", "network"].forEach(src => { if (map.getSource(src)) map.removeSource(src); });
        };
    }, [map, mapRef, tracks, linked, palette, colorMode, id, network]);

    useEffect(() => {
        if (!map || mapRef.current !== map) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        let hovered: string | number | undefined;
        const click = (event: maplibre.MapLayerMouseEvent) => {
            const time = event.features?.[0]?.properties?.time;
            if (typeof time === "number") onPlay(time);
        };
        const mousemove = (event: maplibre.MapLayerMouseEvent) => {
            const point = event.features?.[0];
            if (!point?.properties || point.id === undefined || hovered === point.id) return;
            if (hovered !== undefined) map.setFeatureState({ source: "points", id: hovered }, { hover: false });
            hovered = point.id;
            map.setFeatureState({ source: "points", id: hovered }, { hover: true });
            const time = Number(point.properties.time);
            const content = document.createElement("div");
            content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";
            content.textContent = `${Math.floor(time / 60)}:${String(Math.floor(time) % 60).padStart(2, "0")}`;
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
            map.getCanvas().style.cursor = "pointer";
        };
        const mouseleave = () => {
            if (hovered !== undefined) map.setFeatureState({ source: "points", id: hovered }, { hover: false });
            hovered = undefined;
            popup.remove();
            map.getCanvas().style.cursor = "";
        };
        map.on("click", "points", click);
        map.on("mousemove", "points", mousemove);
        map.on("mouseleave", "points", mouseleave);
        return () => {
            popup.remove();
            map.off("click", "points", click);
            map.off("mousemove", "points", mousemove);
            map.off("mouseleave", "points", mouseleave);
            if (hovered !== undefined && map.getSource("points")) map.setFeatureState({ source: "points", id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, mapRef, onPlay]);

    useEffect(() => {
        if (map && mapRef.current === map) highlight(map);
    }, [map, mapRef, current]);

    return <MapView containerRef={container} sx={{ flex: { md: 1 }, aspectRatio: { xs: "16 / 9", md: "auto" } }} />;
}
