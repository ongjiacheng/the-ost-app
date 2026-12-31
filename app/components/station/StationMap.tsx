import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import VolumeOverlay from "../volume/VolumeOverlay";
import { useMapLibre } from "../../hooks/useMapLibre";
import { addCapletShape, addTrainShape, buildTrainFeatures, createCaplet, popupStyle } from "../../lib/map";
import { formatClock } from "../../lib/time";
import { lightTrainLines, trainThemeMap } from "../../lib/train";
import { getVolumeColor, type VolumeMapDataType } from "../../lib/volume";

import type { FeatureCollection, Position } from "geojson";

export type StationMapProps = {
    station: {
        name: string;
        codes: string[];
        coordinates?: Position;
        platformGroups: { coordinates: Position; labels: { lineCode: string; label: string }[] }[];
    };
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: { lineCode: string; name: string; stops: [string, number, number][]; runs: [number, number][] }[];
    volume?: VolumeMapDataType | null;
    focus?: string | null;
    onFlow?: (flow: "from" | "to") => void;
    onClose?: () => void;
};

export default function StationMap({ station, network, tracks, trips, volume, focus, onFlow, onClose }: StationMapProps) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>(), navigate = useNavigate(), { palette } = useTheme();
    const latest = useRef(volume), zoomed = useRef(false);
    const pinned = useRef<string | null>(null), sync = useRef<((vol: VolumeMapDataType | null) => void) | null>(null);
    useEffect(() => { latest.current = volume; }, [volume]);
    const { container, map, mode } = useMapLibre({
        center: station.coordinates as [number, number] | undefined, zoom: 17, disabled: !station.coordinates, dep: station.name,
        onLoad: (map, mode) => {
            const colors = Object.fromEntries(Object.entries(trainThemeMap).map(([code, value]) => [code, value[mode]]));
            const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false }).setDOMContent(content);
            const pin = new maplibre.Popup({ closeButton: true, closeOnClick: false, offset: 10 });
            detail.style.display = "block";
            let pointer: maplibre.MapMouseEvent | undefined, timer: ReturnType<typeof setInterval>, disposed = false;
            let hovered: string | number | undefined;
            const fill = (props: Record<string, unknown>, vol: VolumeMapDataType) => {
                const code = String(props.code), codes = String(props.codes ?? props.code), name = String(props.name);
                content.style.cssText = popupStyle;
                if (vol.selectedNode && !props.selected) {
                    const first = vol.flow === "from" ? vol.selectedNode.code : code;
                    const second = vol.flow === "from" ? code : vol.selectedNode.code;
                    const pct = Number(props.share) >= 0 ? ` (${Math.round(Number(props.share) * 100)}%)` : "";
                    detail.textContent = `${Number(props.value).toLocaleString()} commuters${pct}`;
                    content.replaceChildren(...createCaplet("station", first), "→ ", ...createCaplet("station", second), `\n${name}`, detail);
                } else {
                    detail.textContent = `${vol.flow === "from" ? "Board" : "Alight"}: ${Number(props.value).toLocaleString()}`;
                    content.replaceChildren(...createCaplet("station", codes), name, detail);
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
                    id: "network", type: "line", source: "network",
                    paint: {
                        "line-color": ["to-color", ["get", ["get", "lineCode"], ["literal", colors]], palette.primary.main],
                        "line-width": 4, "line-opacity": 0.82,
                    },
                });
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
                    id: "exits", type: "symbol", source: "exits", paint: { "text-color": "#222" },
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                        "icon-image": "exit", "text-field": ["get", "exit"], "text-size": 10,
                    },
                });
                for (const key of ["stop", "station"] as const) {
                    const id = `${key}s`, features = network.features.filter(f => f.properties?.[key] != null);
                    addCapletShape(map, features, key, palette.primary.main);
                    map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                    map.addLayer({
                        id, type: "symbol", source: id,
                        layout: {
                            "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": `${key}-{${key}}`,
                            "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0],
                        },
                    });
                }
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
                                badge.fillStyle = lightTrainLines.has(prefix) ? "#222" : "#FFF";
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
                map.addSource("trains", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
                addTrainShape(map, mode);
                map.addLayer({
                    id: "trains", type: "symbol", source: "trains",
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "train-{lineCode}",
                        "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport",
                    },
                });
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
                setSource(map.getSource<maplibre.GeoJSONSource>("trains")!);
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
                        popup.setOffset(10).setLngLat(event.lngLat).addTo(map);
                        return;
                    }
                    const feature = event.type === "mouseout"
                        ? undefined : map.queryRenderedFeatures(event.point, { layers: ["trains", "platforms", "stops", "stations"] })[0];
                    const data = feature?.properties;
                    map.getCanvas().style.cursor = data?.stop || data?.slug ? "pointer" : "";
                    if (feature?.layer.id === "trains") {
                        const { run, name, departure, arrival } = feature.properties, now = Date.now() / 1000, departing = now < departure;
                        const seconds = Math.max(0, Math.ceil((departing ? departure : arrival) - now));
                        content.style.cssText = popupStyle;
                        identifier.textContent = String(run);
                        detail.textContent = `${departing ? "Departs" : "Arrives"} ${formatClock(seconds)}`;
                        content.replaceChildren(identifier, ` to ${name}`, detail);
                        popup.setOffset(8);
                    } else if (data?.stop || data?.station) {
                        content.style.cssText = "color:#222";
                        content.replaceChildren(...createCaplet(data.stop ? "stop" : "station", data.stop ?? data.stationCodes), data.name);
                        popup.setOffset(10);
                    } else return popup.remove();
                    popup.setLngLat(event.lngLat).addTo(map);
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
                    const data = map.queryRenderedFeatures(event.point, { layers: ["trains", "platforms", "stops", "stations"] })[0]?.properties;
                    if (data?.stop) navigate(`/stop/${data.stop}`);
                    else if (data?.slug) navigate(`/station/${data.slug}`);
                });
            });
            return () => {
                disposed = true; clearInterval(timer); pinned.current = null; sync.current = null;
                window.removeEventListener("keydown", esc); setSource(undefined); popup.remove(); pin.remove();
            };
        },
    });

    useEffect(() => {
        if (!source || !trips.length || volume) return;
        const runs = trips
            .flatMap(({ runs, stops, lineCode, name }) => runs.map(([start, run]) => ({ start, run, name, stops, lineCode })))
            .sort((a, b) => a.start - b.start);
        const timer = setInterval(() => {
            source.setData({ type: "FeatureCollection", features: buildTrainFeatures(runs, tracks, Date.now() / 1000) });
        }, 100);
        return () => clearInterval(timer);
    }, [source, trips, tracks, volume]);

    useEffect(() => {
        if (!map || !source || !mode || !map.getSource("vol-nodes")) return;
        const active = Boolean(volume);
        for (const id of ["exits", "stops", "stations", "platforms", "trains"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "none" : "visible");
        }
        if (map.getLayer("network")) map.setPaintProperty("network", "line-opacity", active ? 0.25 : 0.82);
        for (const id of ["vol-selected", "vol-nodes"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "visible" : "none");
        }
        if (!volume) {
            sync.current?.(null);
            if (zoomed.current && station.coordinates) {
                zoomed.current = false;
                map.flyTo({ center: station.coordinates as [number, number], zoom: 17, duration: 400 });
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
                    code: node.code, codes: node.codes ?? node.code, name: node.name, boardings: node.boardings, alightings: node.alightings,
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
            if (!bounds.isEmpty()) { zoomed.current = true; map.fitBounds(bounds, { padding: 48, maxZoom: 14, duration: 400 }); }
        }
    }, [map, source, mode, volume, focus, palette, station.coordinates]);

    useEffect(() => {
        if (!map || !volume || !focus) return;
        const target = volume.nodes.find(node => node.code === focus && node.coordinates.length === 2);
        if (target) map.easeTo({ center: target.coordinates as [number, number], zoom: Math.max(map.getZoom(), 14), duration: 400 });
    }, [map, volume, focus]);

    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms ` +
        station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    if (!station.coordinates) {
        return (
            <Paper role="region" aria-label={label} sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320 }}>
                <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
            </Paper>
        );
    }
    return (
        <MapView containerRef={container} ariaLabel={label}>
            {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
        </MapView>
    );
}
