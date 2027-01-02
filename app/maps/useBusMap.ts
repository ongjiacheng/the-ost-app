import { useEffect, useEffectEvent, useMemo } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, LineString, Point, Position } from "geojson";
import * as maplibre from "maplibre-gl";
import { useBusPositions } from "../hooks/useBus";
import { busLoadMap, busThemeMap, getBusPredictions, type BusArrival, type BusCall, type BusService } from "../lib/bus";
import { nodeHref, serviceHref, type PlaybackStatus } from "../lib/transport";
import type { VolumeMap } from "../lib/volume";
import { addBusLayers, addNodeLayers } from "./layers";
import { renderBusPopup, renderNodePopup, useMapPopup } from "./popups";
import { useMapLibre, useNodeMap } from "./useMapLibre";
import { useNodeVolumeMap, useServiceVolumeMap } from "./useVolumeMap";

const busHide = ["route", "stops", "current", "buses"];
const stopHide = ["buses", "stops", "stations"], stopDim = { id: "after", base: 1 };

export function useBusIndexMap(stops: FeatureCollection<Point, { code: string; name: string }>) {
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
        render: (parts, { properties: props }) => { renderNodePopup(parts, "stop", props.code, props.name); return true; },
        click: hit => navigate(nodeHref("stop", hit.properties.code)),
    });
    return container;
}

export function useStopMap({ stop, network, services, volume, focus }: {
    stop: { code: string; name: string; coordinates?: Position };
    network: FeatureCollection;
    services: BusArrival["Services"] | undefined;
    volume?: VolumeMap | null;
    focus?: string | null;
}) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map, mode, source } = useNodeMap(stop.code, stop.coordinates, network, map => {
        map.addLayer({
            id: "before", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], true], layout: { "line-cap": "round" },
            paint: { "line-color": "#A1D242", "line-width": 4, "line-opacity": 0.1, "line-dasharray": [0, 2] },
        });
        map.addLayer({
            id: "after", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], false],
            paint: { "line-color": "#A1D242", "line-width": 4 },
        });
        addBusLayers(map, palette, "service");
        addNodeLayers(map, network, palette.primary.main, "buses");
        return "buses";
    });
    useMapPopup(map, Boolean(source) && !volume, {
        layers: ["buses", "stations", "stops", "before", "after"],
        render: (parts, { layer, properties: props }) => {
            if (layer.id === "buses") renderBusPopup(parts, props);
            else if (props.station) renderNodePopup(parts, "station", props.station, props.name);
            else if (props.stop) renderNodePopup(parts, "stop", props.stop, props.name);
            else parts.content.textContent = props.service ?? props.name;
            return !props.stop;
        },
        click: ({ properties: props }) => {
            if (props.station) navigate(nodeHref("station", props.name));
            else if (props.service) navigate(serviceHref({ mode: "bus", code: props.service }));
        },
    });
    useNodeVolumeMap({
        map, ready: Boolean(source), mode, kind: "stop", center: stop.coordinates, volume, focus, hide: stopHide, dim: stopDim, maxZoom: 15,
    });
    useEffect(() => {
        if (!source || volume) return;
        const features: FeatureCollection["features"] = [];
        for (const service of services ?? []) {
            for (const bus of getBusPredictions(service)) {
                const lng = Number(bus?.Longitude), lat = Number(bus?.Latitude);
                if (!lng || !lat || Math.abs(lng) > 180 || Math.abs(lat) > 90) continue;
                features.push({
                    type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] },
                    properties: {
                        color: busLoadMap[bus.Load] ? palette[busLoadMap[bus.Load].color].main : palette.text.disabled,
                        service: String(service.ServiceNo), type: bus.Type, load: bus.Load, eta: Date.parse(bus.EstimatedArrival),
                    },
                });
            }
        }
        source.setData({ type: "FeatureCollection", features });
    }, [source, services, palette, volume]);
    return container;
}

export function useBusMap({ service, network: collection, route, statuses, onPlay, volume, onSelect }: {
    service: BusService; network: FeatureCollection<LineString>; route: BusCall[]; statuses: PlaybackStatus[];
    onPlay: (start: number) => void; volume?: VolumeMap | null; onSelect?: (id: number | null) => void;
}) {
    const { palette } = useTheme(), active = Boolean(volume);
    const bounds = useMemo(() => {
        const b = new maplibre.LngLatBounds();
        route.forEach(stop => b.extend([stop.Longitude, stop.Latitude]));
        collection.features.forEach(f => f.geometry.coordinates.forEach(c => b.extend(c as [number, number])));
        return b;
    }, [collection, route]);
    const { container, map, ref, mode } = useMapLibre({ bounds, fitBoundsOptions: { padding: 50 }, dep: bounds });

    const highlight = useEffectEvent((map: maplibre.Map) => {
        if (!map.getLayer("current") || volume) return;
        const previous = statuses.flatMap((status, i) => status === "previous" ? [i] : []);
        const base = busThemeMap[service.Operator] || palette.primary.main;
        map.setFilter("current", ["in", ["id"], ["literal", [statuses.indexOf("current"), statuses.indexOf("next")]]]);
        map.setPaintProperty("current", "circle-color", [
            "case", ["==", ["id"], statuses.indexOf("current")], palette.secondary.main, palette.primary.main,
        ]);
        if (map.getLayer("stops")) {
            map.setPaintProperty("stops", "circle-color", [
                "case",
                ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
                ["in", ["id"], ["literal", previous]], palette.text.disabled, base,
            ]);
        }
        const index = statuses.indexOf("next") >= 0 ? statuses.indexOf("next") : statuses.indexOf("current");
        if (route[index]) {
            const b = new maplibre.LngLatBounds([route[index].Longitude, route[index].Latitude], [route[index].Longitude, route[index].Latitude]);
            if (route[index - 1]) b.extend([route[index - 1].Longitude, route[index - 1].Latitude]);
            map.fitBounds(b, { padding: 20, maxZoom: 15, duration: 1000 });
        }
    });

    const buses = useBusPositions(route, service, Boolean(map) && !active);
    useEffect(() => {
        if (!map || ref.current !== map || !mode) return;
        const color = busThemeMap[service.Operator] ?? palette.primary.main;
        map.addSource("route", { type: "geojson", data: collection });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 4 } });
        const features = route.map(({ id, code, name, coordinates, time }) => ({
            type: "Feature" as const, id, properties: { start: time ?? 0, code, name }, geometry: { type: "Point" as const, coordinates },
        }));
        map.addSource("stops", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
            id: "current", type: "circle", source: "stops", filter: ["==", ["id"], -1],
            paint: { "circle-color": palette.primary.light, "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 16, 12] },
        });
        map.addLayer({
            id: "stops", type: "circle", source: "stops",
            paint: {
                "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"], color],
                "circle-radius": ["interpolate", ["linear"], ["zoom"],
                    10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                    16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8],
                ],
            },
        });
        addBusLayers(map, palette, "type");
        highlight(map);
        return () => {
            ["buses", "stops", "current", "route"].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); });
            ["buses", "stops", "route"].forEach(id => { if (map.getSource(id)) map.removeSource(id); });
        };
    }, [map, ref, collection, route, service.Operator, palette, mode]);

    useServiceVolumeMap({
        map, ready: Boolean(map), mode, kind: "stop", volume, hide: busHide,
        onSelect: id => onSelect?.(typeof id === "number" ? id : null),
    });
    useEffect(() => {
        if (!map || ref.current !== map || bounds.isEmpty()) return;
        const frame = requestAnimationFrame(() => { map.resize(); map.fitBounds(bounds, { padding: 50, duration: 300 }); });
        return () => cancelAnimationFrame(frame);
    }, [map, ref, bounds, active]);
    useMapPopup(map, !active, {
        layers: ["buses", "stops"], highlight: "stops", target: "stops",
        render: (parts, { layer, properties: props }) => {
            if (layer.id === "buses") renderBusPopup(parts, props);
            else renderNodePopup(parts, "stop", props.code, props.name);
            return layer.id === "stops";
        },
        click: hit => onPlay(hit.properties.start),
    });
    useEffect(() => {
        if (!map || ref.current !== map || active || !buses) return;
        map.getSource<maplibre.GeoJSONSource>("buses")?.setData({
            type: "FeatureCollection",
            features: buses.map(({ lng, lat, ...bus }) => ({
                type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] },
                properties: { ...bus, color: busLoadMap[bus.load] ? palette[busLoadMap[bus.load].color].main : palette.text.disabled },
            })),
        });
    }, [map, ref, buses, active, palette]);
    useEffect(() => { if (map && ref.current === map) highlight(map); }, [map, ref, statuses]);
    return container;
}
