import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import busType from "../../assets/bus_type.json";
import MapView from "../MapView";
import VolumeOverlay from "../volume/VolumeOverlay";
import { useMapLibre } from "../../hooks/useMapLibre";
import { busLoadMap, formatBusArrival, formatBusMeta } from "../../lib/bus";
import { slugifyStation } from "../../lib/format";
import { addBusShape, addCapletShape, createCaplet, popupStyle } from "../../lib/map";
import { getVolumeColor, type VolumeMapDataType } from "../../lib/volume";

import type { FeatureCollection, Position } from "geojson";
import type { BusArrivalType } from "../../types";

export type StopMapProps = {
    stop: { code: string; name: string; coordinates?: Position };
    network: FeatureCollection;
    services: BusArrivalType["Services"] | undefined;
    volume?: VolumeMapDataType | null;
    focus?: string | null;
    onFlow?: (flow: "from" | "to") => void;
    onClose?: () => void;
};

export default function StopMap({ stop, network, services, volume, focus, onFlow, onClose }: StopMapProps) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>(), navigate = useNavigate(), { palette } = useTheme();
    const latest = useRef(volume), zoomed = useRef(false);
    const pinned = useRef<string | null>(null), sync = useRef<((vol: VolumeMapDataType | null) => void) | null>(null);
    useEffect(() => { latest.current = volume; }, [volume]);
    const { container, map, mode } = useMapLibre({
        center: stop.coordinates as [number, number] | undefined, zoom: 17, disabled: !stop.coordinates, dep: stop.code,
        onLoad: map => {
            const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
            detail.style.display = "block";
            content.style.cssText = popupStyle;
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
            const pin = new maplibre.Popup({ closeButton: true, closeOnClick: false, offset: 10 });
            let pointer: maplibre.MapMouseEvent | undefined, timer: ReturnType<typeof setInterval> | undefined, disposed = false;
            let hovered: string | number | undefined;
            const fill = (props: Record<string, unknown>, vol: VolumeMapDataType) => {
                const code = String(props.code), name = String(props.name);
                if (vol.selectedNode && !props.selected) {
                    const first = vol.flow === "from" ? vol.selectedNode.code : code;
                    const second = vol.flow === "from" ? code : vol.selectedNode.code;
                    const pct = Number(props.share) >= 0 ? ` (${Math.round(Number(props.share) * 100)}%)` : "";
                    detail.textContent = `${Number(props.value).toLocaleString()} commuters${pct}`;
                    content.replaceChildren(...createCaplet("stop", first), "→ ", ...createCaplet("stop", second), `\n${name}`, detail);
                } else {
                    detail.textContent = `${vol.flow === "from" ? "Board" : "Alight"}: ${Number(props.value).toLocaleString()}`;
                    content.replaceChildren(...createCaplet("stop", code), name, detail);
                }
            };
            pin.on("close", () => { pinned.current = null; });
            sync.current = vol => {
                if (!vol) { pin.remove(); return; }
                if (!pinned.current || !pin.isOpen()) return;
                const item = vol.nodes.find(n => n.code === pinned.current);
                if (item) fill({ ...item, share: item.share ?? -1, selected: item.id === vol.selected }, vol);
                else pin.remove();
            };
            const esc = (event: KeyboardEvent) => { if (event.key === "Escape" && pinned.current) pin.remove(); };
            window.addEventListener("keydown", esc);
            document.fonts.load("700 40px Inter", "NS12345").catch(() => {}).then(() => {
                if (disposed) return;
                map.addSource("network", {
                    type: "geojson", data: { type: "FeatureCollection", features: network.features.filter(f => f.geometry.type === "LineString") },
                });
                map.addLayer({
                    id: "before", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], true], layout: { "line-cap": "round" },
                    paint: { "line-color": "#A1D242", "line-width": 4, "line-opacity": 0.1, "line-dasharray": [0, 2] },
                });
                map.addLayer({
                    id: "after", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], false],
                    paint: { "line-color": "#A1D242", "line-width": 4 },
                });
                map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
                addBusShape(map, [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled], 68);
                map.addLayer({
                    id: "buses", type: "symbol", source: "buses",
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                        "icon-image": "bus-{color}", "text-field": ["get", "service"], "text-size": 10, "text-offset": [0, -0.1],
                    },
                    paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] },
                });
                for (const key of ["station", "stop"] as const) {
                    const id = `${key}s`, features = network.features.filter(f => f.properties?.[key] != null);
                    addCapletShape(map, features, key, palette.primary.main);
                    map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                    map.addLayer({
                        id, type: "symbol", source: id,
                        layout: {
                            "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": `${key}-{${key}}`,
                            "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0],
                        },
                    }, "buses");
                }
                map.addSource("vol-nodes", { type: "geojson", data: { type: "FeatureCollection", features: [] }, generateId: true });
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
                setSource(map.getSource<maplibre.GeoJSONSource>("buses")!);
                const layers = ["buses", "stations", "stops", "before", "after"];
                const hover = (event: maplibre.MapMouseEvent) => {
                    const vol = latest.current;
                    if (hovered !== undefined) { map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: false }); hovered = undefined; }
                    if (vol) {
                        const hit = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers: ["vol-nodes"] })[0];
                        const data = hit?.properties;
                        if (hit?.id !== undefined) { hovered = hit.id; map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: true }); }
                        map.getCanvas().style.cursor = data ? "pointer" : "";
                        if (pinned.current) return;
                        if (!data) { popup.remove(); return; }
                        fill(data, vol);
                        popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                        return;
                    }
                    const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers })[0];
                    const data = feature?.properties;
                    if (!data) { map.getCanvas().style.cursor = ""; popup.remove(); return; }
                    map.getCanvas().style.cursor = data.stop ? "" : "pointer";
                    if (feature.layer.id === "buses") {
                        const info = formatBusMeta(data.type, data.load);
                        identifier.textContent = `${
                            busType.find(item => item.services.flat().includes(String(data.service)))?.type ?? "Bus"
                        } ${data.service}`;
                        detail.textContent = Number.isFinite(data.eta) ? `Arrives ${formatBusArrival(data.eta, Date.now())}` : "";
                        content.replaceChildren(identifier, info ? `\n${info}` : "", ...(detail.textContent ? [detail] : []));
                    } else {
                        content.replaceChildren(
                            ...(data.station ? createCaplet("station", String(data.station))
                                : data.stop ? createCaplet("stop", String(data.stop)) : []),
                            data.service ?? data.name ?? "",
                        );
                    }
                    popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                };
                map.on("mousemove", event => hover(pointer = event));
                map.on("mouseout", event => { pointer = undefined; hover(event); });
                timer = setInterval(() => { if (pointer && popup.isOpen() && !latest.current) hover(pointer); }, 1000);
                map.on("click", event => {
                    const vol = latest.current;
                    if (vol) {
                        const hit = map.queryRenderedFeatures(event.point, { layers: ["vol-nodes"] })[0];
                        if (!hit) { if (pinned.current) pin.remove(); return; }
                        pinned.current = String(hit.properties.code);
                        popup.remove();
                        fill(hit.properties, vol);
                        if (pin.isOpen()) pin.setLngLat(event.lngLat);
                        else pin.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                        return;
                    }
                    const data = map.queryRenderedFeatures(event.point, { layers })[0]?.properties;
                    if (data?.station) navigate(`/station/${slugifyStation(data.name)}`);
                    else if (data?.service) navigate(`/bus/${data.service}`);
                });
            });
            return () => {
                disposed = true; clearInterval(timer); pinned.current = null; sync.current = null;
                window.removeEventListener("keydown", esc); setSource(undefined); popup.remove(); pin.remove();
            };
        },
    });

    useEffect(() => {
        if (!source || volume) return;
        const features: FeatureCollection["features"] = [];
        for (const service of services ?? []) {
            for (const bus of [service.NextBus, service.NextBus2, service.NextBus3]) {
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

    useEffect(() => {
        if (!map || !source || !mode || !map.getSource("vol-nodes")) return;
        const active = Boolean(volume);
        for (const id of ["buses", "stops", "stations"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "none" : "visible");
        }
        if (map.getLayer("after")) map.setPaintProperty("after", "line-opacity", active ? 0.25 : 1);
        for (const id of ["vol-selected", "vol-nodes"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "visible" : "none");
        }
        if (!volume) {
            sync.current?.(null);
            if (zoomed.current && stop.coordinates) {
                zoomed.current = false;
                map.flyTo({ center: stop.coordinates as [number, number], zoom: 17, duration: 400 });
            }
            return;
        }
        const colors = {
            disabled: palette.grey[mode === "dark" ? 700 : 400], info: palette.info.main,
            success: palette.success.main, warning: palette.warning.main, error: palette.error.main,
        };
        const points = volume.nodes.filter(node => node.coordinates.length === 2);
        map.removeFeatureState({ source: "vol-nodes" });
        map.getSource<maplibre.GeoJSONSource>("vol-nodes")?.setData({
            type: "FeatureCollection",
            features: points.map(node => ({
                type: "Feature", geometry: { type: "Point", coordinates: node.coordinates },
                properties: {
                    code: node.code, name: node.name, boardings: node.boardings, alightings: node.alightings,
                    value: node.value, ratio: node.id === volume.selected ? 1 : node.value / volume.maxNode,
                    share: node.share ?? -1, selected: node.id === volume.selected, focused: node.code === focus,
                },
            })),
        });
        map.setPaintProperty("vol-nodes", "circle-color", [
            "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
            ["get", "selected"], palette.primary.main, getVolumeColor(colors, volume.scale),
        ]);
        sync.current?.(volume);
        if (!zoomed.current && points.length > 1) {
            const bounds = new maplibre.LngLatBounds();
            for (const node of points) bounds.extend(node.coordinates as [number, number]);
            if (!bounds.isEmpty()) { zoomed.current = true; map.fitBounds(bounds, { padding: 48, maxZoom: 15, duration: 400 }); }
        }
    }, [map, source, mode, volume, focus, palette, stop.coordinates]);

    useEffect(() => {
        if (!map || !volume || !focus) return;
        const target = volume.nodes.find(node => node.code === focus && node.coordinates.length === 2);
        if (target) map.easeTo({ center: target.coordinates as [number, number], zoom: Math.max(map.getZoom(), 14), duration: 400 });
    }, [map, volume, focus]);

    if (!stop.coordinates) {
        return (
            <Paper role="region" aria-label="Map" sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320 }}>
                <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
            </Paper>
        );
    }
    return (
        <MapView containerRef={container}>
            {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
        </MapView>
    );
}
