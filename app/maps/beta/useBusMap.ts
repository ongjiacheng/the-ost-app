import { useEffect, useEffectEvent, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, LineString } from "geojson";
import * as maplibre from "maplibre-gl";
import { useBusPositions } from "../../hooks/useBusPositions";
import { busLoadMap, busThemeMap } from "../../lib/bus/catalog";
import { addBusLayers } from "../layers";
import { renderBusPopup, renderNodePopup } from "../popups";
import { useMapLibre } from "../useMapLibre";
import { useMapPopup } from "../useMapPopup";
import { useServiceVolumeMap } from "../useServiceVolumeMap";
import type { BusCall, BusService } from "../../lib/bus/types";
import type { Flow } from "../../lib/transport";
import type { VolumeMap } from "../../lib/volume/types";
import type { PlaybackStatus } from "../../lib/video";

const hide = ["route", "stops", "current", "buses"];

export type BusMapOptions = {
    service: BusService;
    network: FeatureCollection<LineString>;
    route: BusCall[];
    statuses: PlaybackStatus[];
    onPlay: (start: number) => void;
    volume?: VolumeMap | null;
    onSelect?: (id: number | null) => void;
    onFlow?: (flow: Flow) => void;
};

export function useBusMap({ service, network: collection, route, statuses, onPlay, volume, onSelect }: BusMapOptions) {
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
        const base = (mode && busThemeMap[service.Operator]?.[mode]) || palette.primary.main;
        map.setFilter("current", ["in", ["id"], ["literal", [statuses.indexOf("current"), statuses.indexOf("next")]]]);
        map.setPaintProperty("current", "circle-color", [
            "case", ["==", ["id"], statuses.indexOf("current")], palette.secondary.main, palette.primary.main,
        ]);
        if (map.getLayer("stops")) {
            map.setPaintProperty("stops", "circle-color", [
                "case",
                ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
                ["in", ["id"], ["literal", previous]], palette.text.disabled,
                base,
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
        const color = busThemeMap[service.Operator]?.[mode] ?? palette.primary.main;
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
        map, ready: Boolean(map), mode, kind: "stop", volume, hide,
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
    return { container };
}
