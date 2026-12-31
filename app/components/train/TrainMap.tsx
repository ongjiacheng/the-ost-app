import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import VolumeOverlay from "../volume/VolumeOverlay";
import { SINGAPORE_BOUNDS, useMapLibre } from "../../hooks/useMapLibre";
import { clearCache, CROWD_TTL, fetchTrainCrowd, GTFS_TTL } from "../../lib/cache";
import { addTrainShape, buildTrainFeatures, createCaplet, popupStyle } from "../../lib/map";
import { formatClock } from "../../lib/time";
import { trainLines, trainLoadMap, trainThemeMap } from "../../lib/train";
import { getVolumeColor, type VolumeMapDataType } from "../../lib/volume";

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
    const pinned = useRef<{ layer: string; key: string } | null>(null);
    const sync = useRef<((vol: VolumeMapDataType) => void) | null>(null);
    const latest = useEffectEvent(() => volume);
    const select = useEffectEvent((id: string | null) => onSelect?.(id));

    useEffect(() => {
        if (volume) return;
        const controller = new AbortController();
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            try {
                const data = await fetchTrainCrowd(line ? [line] : Object.keys(trainLines), controller.signal);
                if (!controller.signal.aborted) setCrowd(data);
            } catch { if (!controller.signal.aborted) setCrowd({}); }
            if (!controller.signal.aborted) timer = setTimeout(refresh, CROWD_TTL - Date.now() % CROWD_TTL);
        }
        refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [line, volume]);

    useEffect(() => {
        const timer = setInterval(() => { clearCache("train:"); revalidate(); }, GTFS_TTL);
        return () => clearInterval(timer);
    }, [revalidate]);

    const { container, map, mode } = useMapLibre({
        onLoad: (instance, scheme) => {
            if (line) {
                const bounds = new maplibre.LngLatBounds();
                for (const { geometry } of network.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
                if (!bounds.isEmpty()) instance.fitBounds(bounds, { padding: 32, duration: 0 });
            }
            const color: maplibre.ExpressionSpecification = [
                "to-color",
                ["get", ["get", "lineCode"], ["literal", Object.fromEntries(Object.entries(trainThemeMap).map(([code, c]) => [code, c[scheme]]))]],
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
            source.setData({ type: "FeatureCollection", features: buildTrainFeatures(trips, tracks, Date.now() / 1000) });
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
        const ramp = getVolumeColor(colors, volume.scale);
        const dim = volume.selected !== null;
        const base = (target ?? network).features.filter(f => f.geometry.type === "LineString");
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
        map.setPaintProperty("vol-segments", "line-color", volume.percent ? getVolumeColor(colors) : ramp);
        map.setPaintProperty("vol-arcs", "line-color", ramp);
        map.setPaintProperty("vol-nodes", "circle-color", [
            "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
            ["get", "selected"], palette.primary.main, ramp,
        ]);
        map.setPaintProperty(
            "vol-nodes", "circle-opacity", dim ? ["case", ["any", ["get", "selected"], [">", ["get", "value"], 0]], 0.95, 0.35] : 0.95
        );
        sync.current?.(volume);
    }, [map, mode, volume, network, target, palette]);

    const active = Boolean(volume), picked = volume?.selected ?? null, zoomed = useRef(false);
    useEffect(() => {
        if (!map || picked === null) return;
        const node = latest()?.selectedNode;
        if (node) map.easeTo({ center: node.coordinates as [number, number], duration: 400 });
    }, [map, picked]);
    useEffect(() => {
        if (!map) return;
        const fit = (collection: FeatureCollection) => {
            const bounds = new maplibre.LngLatBounds();
            for (const { geometry } of collection.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
            if (!bounds.isEmpty()) map.fitBounds(bounds, { padding: 32, duration: 500 });
        };
        if (active && target) { zoomed.current = true; fit(target); }
        else if (zoomed.current) {
            zoomed.current = false;
            if (line) fit(network); else map.fitBounds(SINGAPORE_BOUNDS, { padding: 20, duration: 500 });
        }
    }, [map, line, network, target, active]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const pin = new maplibre.Popup({ closeButton: true, closeOnClick: false, offset: 8 });
        const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = popupStyle;
        let pointer: maplibre.MapMouseEvent | undefined, hovered: string | number | undefined;
        const source = active ? "vol-nodes" : "network", target = active ? "vol-nodes" : "stations";
        const fill = (layer: string, props: Record<string, unknown>, vol: VolumeMapDataType) => {
            if (layer === "vol-nodes") {
                const code = String(props.code), codes = String(props.codes ?? props.code), name = String(props.name);
                if (vol.selectedNode && !props.selected) {
                    const first = vol.flow === "from" ? vol.selectedNode.code : code;
                    const second = vol.flow === "from" ? code : vol.selectedNode.code;
                    const pct = Number(props.share) >= 0 ? ` (${Math.round(Number(props.share) * 100)}%)` : "";
                    detail.textContent = `${Number(props.value).toLocaleString()} commuters${pct}`;
                    content.replaceChildren(
                        ...createCaplet("station", first), "→ ", ...createCaplet("station", second), `\n${name}`, detail
                    );
                } else if (props.selected) {
                    detail.textContent = `${vol.flow === "from" ? "Board" : "Alight"}: ${Number(props.value).toLocaleString()}`;
                    content.replaceChildren(...createCaplet("station", codes), name, detail);
                } else {
                    const b = Number(props.boardings).toLocaleString(), a = Number(props.alightings).toLocaleString();
                    detail.textContent = `Board: ${b} | Alight: ${a}`;
                    content.replaceChildren(...createCaplet("station", codes), name, detail);
                }
            } else if (layer === "vol-segments") {
                const from = String(props.from), to = String(props.to);
                if (vol.selected !== null) {
                    const [a, b] = Number(props.backward) > Number(props.forward) ? [to, from] : [from, to];
                    detail.textContent = `Load: ${Number(props.value).toLocaleString()}`;
                    content.replaceChildren(...createCaplet("station", a), "→ ", ...createCaplet("station", b), detail);
                } else {
                    const fpct = vol.percent && Number(props.fpct) > 0 ? ` (${props.fpct}%)` : "";
                    const bpct = vol.percent && Number(props.bpct) > 0 ? ` (${props.bpct}%)` : "";
                    const top = document.createElement("div"), bot = document.createElement("div");
                    top.style.marginBottom = "4px";
                    top.replaceChildren(
                        ...createCaplet("station", from), "→ ", ...createCaplet("station", to),
                        `${Number(props.forward).toLocaleString()}${fpct}`,
                    );
                    bot.replaceChildren(
                        ...createCaplet("station", to), "→ ", ...createCaplet("station", from),
                        `${Number(props.backward).toLocaleString()}${bpct}`,
                    );
                    content.replaceChildren(top, bot);
                }
            } else {
                detail.textContent = `${Number(props.value).toLocaleString()} commuters`;
                content.replaceChildren(...createCaplet("station", String(props.from)), "→ ", ...createCaplet("station", String(props.to)), detail);
            }
        };
        pin.on("close", () => { pinned.current = null; });
        sync.current = (vol: VolumeMapDataType) => {
            if (!pinned.current || !pin.isOpen()) return;
            const { layer, key } = pinned.current;
            if (layer === "vol-nodes") {
                const item = vol.nodes.find(n => n.code === key);
                if (item) fill(layer, { ...item, share: item.share ?? -1, selected: item.id === vol.selected }, vol);
                else pin.remove();
            } else if (layer === "vol-segments") {
                const item = vol.segments.find(s => `${s.from}->${s.to}` === key);
                if (item) fill(layer, { ...item, fpct: item.fpct ?? 0, bpct: item.bpct ?? 0 }, vol);
                else pin.remove();
            } else {
                const item = vol.arcs.find(a => `${a.from}->${a.to}` === key);
                if (item) fill(layer, item, vol);
                else pin.remove();
            }
        };
        const click = (event: maplibre.MapMouseEvent) => {
            if (active) {
                const vol = latest();
                const hit = map.queryRenderedFeatures(event.point, { layers: ["vol-nodes", "vol-segments", "vol-arcs"] })[0];
                if (!hit) {
                    if (pinned.current) pin.remove();
                    else if (vol?.selected != null) select(null);
                    return;
                }
                const props = hit.properties, layer = hit.layer.id;
                if (layer === "vol-nodes" && typeof props.code === "string") select(props.code === vol?.selected ? null : props.code);
                pinned.current = { layer, key: layer === "vol-nodes" ? props.code : `${props.from}->${props.to}` };
                popup.remove();
                if (vol) fill(layer, props, vol);
                if (pin.isOpen()) pin.setLngLat(event.lngLat);
                else pin.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
            } else {
                const slug = map.queryRenderedFeatures(event.point, { layers: ["stations"] })[0]?.properties?.slug;
                if (slug) navigate(`/station/${slug}`);
            }
        };
        const hover = (event: maplibre.MapMouseEvent) => {
            const layers = active ? ["vol-nodes", "vol-segments", "vol-arcs"] : ["trains", "stations"];
            const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers })[0];
            const node = feature?.layer.id === target ? feature.id : undefined;
            if (node !== hovered) {
                if (hovered !== undefined && map.getSource(source)) map.removeFeatureState({ source, id: hovered }, "hover");
                if (node !== undefined) map.setFeatureState({ source, id: node }, { hover: true });
                hovered = node;
            }
            map.getCanvas().style.cursor = (active ? feature : node !== undefined) ? "pointer" : "";
            if (pinned.current) return;
            if (!feature) { popup.remove(); return; }
            const props = feature.properties, vol = latest();
            if (active && vol) fill(feature.layer.id, props, vol);
            else if (feature.layer.id === "trains") {
                const now = Date.now() / 1000, departing = now < props.departure;
                const seconds = Math.max(0, Math.ceil((departing ? props.departure : props.arrival) - now));
                detail.textContent = `${departing ? "Departs" : "Arrives"} ${formatClock(seconds)}`;
                identifier.textContent = String(props.run);
                const match = /^([A-Z]{2}(?:\d+|[A-Z]))\s+(.+)$/.exec(props.name);
                content.replaceChildren(identifier, "\nto ", ...(match ? [...createCaplet("station", match[1]), match[2]] : [props.name]), detail);
            } else if (node !== undefined) {
                const level: TrainCrowdType["CrowdLevel"] = map.getFeatureState({ source: "network", id: node }).crowd ?? "NA";
                detail.textContent = level === "NA" ? "Crowd Unavailable" : `${trainLoadMap[level].label} Crowd`;
                content.replaceChildren(...createCaplet("station", props.stationCodes ?? ""), props.name, detail);
            }
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const move = (event: maplibre.MapMouseEvent) => hover(pointer = event);
        const out = (event: maplibre.MapMouseEvent) => { pointer = undefined; hover(event); };
        const key = (event: KeyboardEvent) => {
            if (!active || event.key !== "Escape") return;
            if (pinned.current) pin.remove();
            else if (latest()?.selected != null) select(null);
        };
        const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
        window.addEventListener("keydown", key);
        map.on("click", click);
        map.on("mousemove", move);
        map.on("mouseout", out);
        return () => {
            clearInterval(timer); pinned.current = null; sync.current = null; popup.remove(); pin.remove();
            window.removeEventListener("keydown", key);
            map.off("click", click); map.off("mousemove", move); map.off("mouseout", out);
            if (hovered !== undefined && map.getSource(source)) map.removeFeatureState({ source, id: hovered }, "hover");
            map.getCanvas().style.cursor = "";
        };
    }, [map, navigate, active]);

    return (
        <MapView containerRef={container}>
            {volume && onFlow && onSelect && (
                <VolumeOverlay volume={volume} onFlow={onFlow} onClear={() => onSelect(null)} lockFlow={lockFlow} />
            )}
        </MapView>
    );
}
