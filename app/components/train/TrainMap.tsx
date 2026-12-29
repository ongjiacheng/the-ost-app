import { useEffect, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import VolumeOverlay from "../VolumeOverlay";
import { useMapLibre } from "../../hooks/useMapLibre";
import { addTrainShape, createStationCaplet, interpolateTrainLocation, popupStyle } from "../../lib/map";
import { formatClock } from "../../lib/time";
import { trainCrowdMap, trainLineMap, trainLines } from "../../lib/train";
import { percentColorExpr, volumeColorExpr, type VolumeMapDataType } from "../../lib/volume";

import type { FeatureCollection, Position } from "geojson";
import type { TrainCrowdType, TrainTripType } from "../../types";

export type TrainMapProps = {
    line?: string;
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: { id: string; start: number; stops: TrainTripType["stops"]; lineCode: string; name: string; run: number; }[];
    volume?: VolumeMapDataType | null;
    target?: FeatureCollection | null;
    onSelect?: (id: string | null) => void;
    onFlow?: (flow: "from" | "to") => void;
    lockFlow?: boolean;
};

export default function TrainMap({ line, network, tracks, trips, volume, target, onSelect, onFlow, lockFlow }: TrainMapProps) {
    const navigate = useNavigate(), { revalidate } = useRevalidator(), { palette } = useTheme();
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});

    useEffect(() => {
        if (volume) return;
        const controller = new AbortController();
        const query = new URLSearchParams((line ? [line] : Object.keys(trainLines)).map(code => ["Line", code]));
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            try {
                const response = await fetch(`/api/train-crowd?${query}`, { signal: controller.signal });
                if (!controller.signal.aborted) setCrowd(response.ok ? await response.json() : {});
            } catch { if (!controller.signal.aborted) setCrowd({}); }
            if (!controller.signal.aborted) timer = setTimeout(refresh, 600_000 - Date.now() % 600_000);
        }
        refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [line, volume]);

    useEffect(() => { const timer = setInterval(revalidate, 55 * 60_000); return () => clearInterval(timer); }, [revalidate]);

    const { container, map, mode } = useMapLibre({
        onLoad: (instance, scheme) => {
            if (line) {
                const bounds = new maplibre.LngLatBounds();
                for (const { geometry } of network.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
                if (!bounds.isEmpty()) instance.fitBounds(bounds, { padding: 32, duration: 0 });
            }
            const color: maplibre.ExpressionSpecification = [
                "to-color",
                ["get", ["get", "lineCode"], ["literal", Object.fromEntries(Object.entries(trainLineMap).map(([code, c]) => [code, c[scheme]]))]],
            ];
            for (const id of ["network", "trains", "vol-base", "vol-segments", "vol-arcs", "vol-nodes"]) {
                instance.addSource(id, {
                    type: "geojson", data: { type: "FeatureCollection", features: [] },
                    generateId: id === "network" || id === "vol-nodes",
                });
            }
            instance.addLayer({
                id: "network", type: "line", source: "network", filter: ["==", ["geometry-type"], "LineString"],
                layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 4 },
            });
            instance.addLayer({
                id: "stations", type: "circle", source: "network", filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 0, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 0, 4],
                    ],
                    "circle-stroke-color": [
                        "match", ["feature-state", "crowd"], "l", palette.success[scheme], "m", palette.warning[scheme],
                        "h", palette.error[scheme], palette.grey[scheme === "dark" ? 700 : 400],
                    ],
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[scheme === "dark" ? "white" : "black"], color,
                    ],
                    "circle-radius": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8],
                    ],
                },
            });
            addTrainShape(instance, scheme);
            instance.addLayer({
                id: "trains", type: "symbol", source: "trains",
                layout: {
                    "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "train-{lineCode}",
                    "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport",
                },
            });
            instance.addLayer({
                id: "vol-base", type: "line", source: "vol-base",
                layout: { visibility: "none", "line-cap": "round", "line-join": "round" },
                paint: { "line-color": color, "line-width": 3, "line-opacity": 0.25 },
            });
            instance.addLayer({
                id: "vol-segments", type: "line", source: "vol-segments",
                layout: { visibility: "none", "line-cap": "round", "line-join": "round" },
                paint: {
                    "line-color": palette.text.disabled,
                    "line-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["+", 2.5, ["*", ["get", "ratio"], 5.5]],
                        16, ["+", 4, ["*", ["get", "ratio"], 9]],
                    ],
                    "line-opacity": ["case", [">", ["get", "value"], 0], 0.9, 0.2],
                },
            });
            instance.addLayer({
                id: "vol-arcs", type: "line", source: "vol-arcs",
                layout: { visibility: "none", "line-cap": "round", "line-join": "round" },
                paint: {
                    "line-color": palette.text.disabled,
                    "line-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["+", 1.5, ["*", ["get", "ratio"], 4.5]],
                        16, ["+", 2.5, ["*", ["get", "ratio"], 7.5]],
                    ],
                    "line-opacity": ["+", 0.35, ["*", ["get", "ratio"], 0.55]],
                },
            });
            instance.addLayer({
                id: "vol-selected", type: "circle", source: "vol-nodes", filter: ["==", ["get", "selected"], true],
                layout: { visibility: "none" },
                paint: {
                    "circle-color": palette.primary.main, "circle-opacity": 0.25,
                    "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 14, 16, 20],
                },
            });
            instance.addLayer({
                id: "vol-nodes", type: "circle", source: "vol-nodes",
                layout: { visibility: "none" },
                paint: {
                    "circle-color": palette.text.disabled,
                    "circle-radius": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["get", "selected"], 9, ["boolean", ["feature-state", "hover"], false], 8,
                            ["+", 4, ["*", ["get", "ratio"], 5]]],
                        16, ["case", ["get", "selected"], 14, ["boolean", ["feature-state", "hover"], false], 12,
                            ["+", 6, ["*", ["get", "ratio"], 8]]],
                    ],
                    "circle-stroke-width": ["case", ["get", "selected"], 3, 1.5],
                    "circle-stroke-color": palette.background.paper,
                },
            });
        },
    });

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network) return;
        map.removeFeatureState({ source: "network" });
        map.getSource<maplibre.GeoJSONSource>("network")?.setData(network);
    }, [map, network]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network || volume) return;
        for (const [id, { properties, geometry }] of network.features.entries()) {
            if (geometry.type === "Point" && properties) {
                map.setFeatureState({ source: "network", id }, { crowd: crowd[properties.code]?.CrowdLevel ?? "NA" });
            }
        }
    }, [map, network, crowd, volume]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.trains || volume) return;
        const source = map.getSource<maplibre.GeoJSONSource>("trains")!;
        function update() {
            const now = Date.now() / 1000, features: FeatureCollection["features"] = [];
            for (const { id, start, run, name, lineCode: prefix, stops } of trips) {
                const pos = interpolateTrainLocation(stops, tracks, now - start);
                if (!pos) continue;
                features.push({
                    type: "Feature", id, geometry: { type: "Point", coordinates: pos.coordinates },
                    properties: { run, name, lineCode: prefix, departure: start + pos.departure, arrival: start + pos.arrival, bearing: pos.bearing },
                });
            }
            source.setData({ type: "FeatureCollection", features });
        }
        update();
        const timer = setInterval(update, 100);
        return () => clearInterval(timer);
    }, [map, trips, tracks, volume]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.["vol-nodes"] || !mode) return;
        const active = Boolean(volume);
        for (const id of ["network", "stations", "trains"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "none" : "visible");
        }
        for (const id of ["vol-base", "vol-segments", "vol-arcs", "vol-selected", "vol-nodes"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "visible" : "none");
        }
        if (!volume) return;
        const colors = {
            disabled: palette.grey[mode === "dark" ? 700 : 400], info: palette.info.main,
            success: palette.success.main, warning: palette.warning.main, error: palette.error.main,
        };
        const ramp = volumeColorExpr(volume.scale, colors);
        const dim = volume.selected !== null;
        const base = [
            ...network.features.filter(f => f.geometry.type === "LineString"),
            ...(target?.features.filter(f => f.geometry.type === "LineString") ?? []),
        ];
        map.getSource<maplibre.GeoJSONSource>("vol-base")?.setData({ type: "FeatureCollection", features: base });
        map.getSource<maplibre.GeoJSONSource>("vol-segments")?.setData({
            type: "FeatureCollection",
            features: volume.segments.map((seg, i) => ({
                type: "Feature", id: i, geometry: { type: "LineString", coordinates: seg.coordinates },
                properties: {
                    from: seg.from, to: seg.to, fromName: seg.fromName, toName: seg.toName,
                    forward: seg.forward, backward: seg.backward, value: seg.value, ratio: seg.value / volume.maxSegment,
                    pct: seg.pct ?? 0, fpct: seg.fpct ?? 0, bpct: seg.bpct ?? 0,
                },
            })),
        });
        map.getSource<maplibre.GeoJSONSource>("vol-arcs")?.setData({
            type: "FeatureCollection",
            features: volume.arcs.map((arc, i) => ({
                type: "Feature", id: i, geometry: { type: "LineString", coordinates: arc.coordinates },
                properties: {
                    from: arc.from, to: arc.to, fromName: arc.fromName, toName: arc.toName,
                    value: arc.value, ratio: arc.value / volume.maxArc,
                },
            })),
        });
        map.removeFeatureState({ source: "vol-nodes" });
        map.getSource<maplibre.GeoJSONSource>("vol-nodes")?.setData({
            type: "FeatureCollection",
            features: volume.nodes.map(node => ({
                type: "Feature", geometry: { type: "Point", coordinates: node.coordinates },
                properties: {
                    code: node.code, codes: node.codes ?? node.code, name: node.name,
                    boardings: node.boardings, alightings: node.alightings,
                    value: node.value, ratio: node.id === volume.selected ? 1 : node.value / volume.maxNode,
                    share: node.share ?? -1, selected: node.id === volume.selected,
                },
            })),
        });
        map.setPaintProperty("vol-segments", "line-color", volume.percent ? percentColorExpr(colors) : ramp);
        map.setPaintProperty("vol-arcs", "line-color", ramp);
        map.setPaintProperty("vol-nodes", "circle-color", [
            "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
            ["get", "selected"], palette.primary.main, ramp,
        ]);
        map.setPaintProperty(
            "vol-nodes", "circle-opacity", dim ? ["case", ["any", ["get", "selected"], [">", ["get", "value"], 0]], 0.95, 0.35] : 0.95
        );
    }, [map, mode, volume, network, target, palette]);

    const active = Boolean(volume);
    useEffect(() => {
        if (!map || !line) return;
        const bounds = new maplibre.LngLatBounds();
        for (const { geometry } of network.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
        if (active) {
            for (const { geometry } of target?.features ?? []) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
        }
        if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 32, duration: 500 });
    }, [map, line, network, target, active]);

    useEffect(() => {
        if (!volume || volume.selected === null || !onSelect) return;
        const key = (e: KeyboardEvent) => { if (e.key === "Escape") onSelect(null); };
        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    }, [volume, onSelect]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = popupStyle;
        let pointer: maplibre.MapMouseEvent | undefined, hovered: string | number | undefined;
        const on = Boolean(volume), source = on ? "vol-nodes" : "network", layer = on ? "vol-nodes" : "stations";
        const click = (event: maplibre.MapMouseEvent) => {
            if (on) {
                const hit = map.queryRenderedFeatures(event.point, { layers: ["vol-nodes"] })[0];
                const code = hit?.properties?.code;
                if (typeof code === "string") onSelect?.(code === volume?.selected ? null : code);
                else if (volume?.selected !== null) onSelect?.(null);
            } else {
                const slug = map.queryRenderedFeatures(event.point, { layers: ["stations"] })[0]?.properties?.slug;
                if (slug) navigate(`/station/${slug}`);
            }
        };
        const hover = (event: maplibre.MapMouseEvent) => {
            const layers = on ? ["vol-nodes", "vol-segments", "vol-arcs"] : ["trains", "stations"];
            const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers })[0];
            const node = feature?.layer.id === layer ? feature.id : undefined;
            if (node !== hovered) {
                if (hovered !== undefined && map.getSource(source)) map.removeFeatureState({ source, id: hovered }, "hover");
                if (node !== undefined) map.setFeatureState({ source, id: node }, { hover: true });
                hovered = node;
            }
            map.getCanvas().style.cursor = node !== undefined ? "pointer" : "";
            if (!feature) { popup.remove(); return; }
            const props = feature.properties;
            if (on && volume) {
                if (feature.layer.id === "vol-nodes") {
                    if (volume.selectedNode && !props.selected) {
                        const first = volume.flow === "from" ? volume.selectedNode.code : props.code;
                        const second = volume.flow === "from" ? props.code : volume.selectedNode.code;
                        const pct = props.share >= 0 ? ` (${Math.round(props.share * 100)}%)` : "";
                        detail.textContent = `${Number(props.value).toLocaleString()} commuters${pct}`;
                        content.replaceChildren(...createStationCaplet(first), "→ ", ...createStationCaplet(second), `\n${props.name}`, detail);
                    } else if (props.selected) {
                        detail.textContent = `${volume.flow === "from" ? "Board" : "Alight"}: ${Number(props.value).toLocaleString()}`;
                        content.replaceChildren(...createStationCaplet(props.codes ?? props.code), props.name, detail);
                    } else {
                        const b = Number(props.boardings).toLocaleString(), a = Number(props.alightings).toLocaleString();
                        detail.textContent = `Board: ${b} | Alight: ${a}`;
                        content.replaceChildren(...createStationCaplet(props.codes ?? props.code), props.name, detail);
                    }
                } else if (feature.layer.id === "vol-segments") {
                    if (volume.selected !== null) {
                        const [a, b] = props.backward > props.forward ? [props.to, props.from] : [props.from, props.to];
                        detail.textContent = `Load: ${Number(props.value).toLocaleString()}`;
                        content.replaceChildren(...createStationCaplet(a), "→ ", ...createStationCaplet(b), detail);
                    } else {
                        const fpct = volume.percent && props.fpct > 0 ? ` (${props.fpct}%)` : "";
                        const bpct = volume.percent && props.bpct > 0 ? ` (${props.bpct}%)` : "";
                        const top = document.createElement("div"), bot = document.createElement("div");
                        top.style.marginBottom = "4px";
                        top.replaceChildren(
                            ...createStationCaplet(props.from), "→ ", ...createStationCaplet(props.to),
                            `${Number(props.forward).toLocaleString()}${fpct}`,
                        );
                        bot.replaceChildren(
                            ...createStationCaplet(props.to), "→ ", ...createStationCaplet(props.from),
                            `${Number(props.backward).toLocaleString()}${bpct}`,
                        );
                        content.replaceChildren(top, bot);
                    }
                } else {
                    detail.textContent = `${Number(props.value).toLocaleString()} commuters`;
                    content.replaceChildren(...createStationCaplet(props.from), "→ ", ...createStationCaplet(props.to), detail);
                }
            } else if (feature.layer.id === "trains") {
                const now = Date.now() / 1000, departing = now < props.departure;
                const seconds = Math.max(0, Math.ceil((departing ? props.departure : props.arrival) - now));
                detail.textContent = `${departing ? "Departs" : "Arrives"} ${formatClock(seconds)}`;
                identifier.textContent = String(props.run);
                const match = /^([A-Z]{2}(?:\d+|[A-Z]))\s+(.+)$/.exec(props.name);
                content.replaceChildren(identifier, "\nto ", ...(match ? [...createStationCaplet(match[1]), match[2]] : [props.name]), detail);
            } else if (node !== undefined) {
                const level: TrainCrowdType["CrowdLevel"] = map.getFeatureState({ source: "network", id: node }).crowd ?? "NA";
                detail.textContent = level === "NA" ? "Crowd Unavailable" : `${trainCrowdMap[level].label} Crowd`;
                content.replaceChildren(...createStationCaplet(props.stationCodes ?? ""), props.name, detail);
            }
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const move = (event: maplibre.MapMouseEvent) => hover(pointer = event);
        const out = (event: maplibre.MapMouseEvent) => { pointer = undefined; hover(event); };
        const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
        map.on("click", click);
        map.on("mousemove", move);
        map.on("mouseout", out);
        return () => {
            clearInterval(timer); popup.remove();
            map.off("click", click); map.off("mousemove", move); map.off("mouseout", out);
            if (hovered !== undefined && map.getSource(source)) map.removeFeatureState({ source, id: hovered }, "hover");
            map.getCanvas().style.cursor = "";
        };
    }, [map, navigate, onSelect, volume]);

    return (
        <MapView containerRef={container}>
            {volume && onFlow && onSelect && (
                <VolumeOverlay volume={volume} onFlow={onFlow} onClear={() => onSelect(null)} lockFlow={lockFlow} />
            )}
        </MapView>
    );
}
