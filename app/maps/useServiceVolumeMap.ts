import { useEffect, useEffectEvent, useRef } from "react";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import * as maplibre from "maplibre-gl";
import { addVolumeLayers, getVolumeColor, setLayerVisibility, setVolumeNodes } from "./layers";
import { getVolumeStops } from "../lib/volume/counts";
import { createCaplet, popupStyle, renderVolumePopup } from "./popups";
import type { NodeKind } from "../lib/transport";
import type { VolumeMap } from "../lib/volume/types";

export function useServiceVolumeMap({
    map, ready, mode, kind, volume, hide, base, color, onSelect,
}: {
    map: maplibre.Map | null | undefined;
    ready: boolean;
    mode: "light" | "dark" | undefined;
    kind: NodeKind;
    volume: VolumeMap | null | undefined;
    hide: string[];
    base?: FeatureCollection | null;
    color?: maplibre.ExpressionSpecification;
    onSelect?: (id: string | number | null) => void;
}) {
    const { palette } = useTheme(), latest = useEffectEvent(() => volume), select = useEffectEvent((id: string | number | null) => onSelect?.(id));
    const pinned = useRef<{ layer: string; key: string | number } | null>(null);
    const sync = useRef<((vol: VolumeMap) => void) | null>(null);
    const active = Boolean(volume), picked = volume?.selected ?? null, train = kind === "station";

    useEffect(() => {
        if (!map || !ready || !mode) return;
        const empty = { type: "FeatureCollection" as const, features: [] };
        if (!map.getSource("vol-nodes")) {
            if (train) {
                map.addSource("vol-base", { type: "geojson", data: empty });
                map.addLayer({
                    id: "vol-base", type: "line", source: "vol-base",
                    layout: { visibility: "none", "line-cap": "round", "line-join": "round" },
                    paint: { "line-color": color ?? palette.text.disabled, "line-width": 3, "line-opacity": 0.25 },
                });
            }
            map.addSource("vol-segments", { type: "geojson", data: empty });
            map.addLayer({
                id: "vol-segments", type: "line", source: "vol-segments",
                layout: { visibility: "none", "line-cap": "round", "line-join": "round" },
                paint: {
                    "line-color": palette.text.disabled,
                    "line-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["+", 2.5, ["*", ["get", "ratio"], 5.5]],
                        16, ["+", 4, ["*", ["get", "ratio"], 9]],
                    ],
                    "line-opacity": ["case", [">", ["get", "value"], 0], 0.9, train ? 0.2 : 0.25],
                },
            });
            if (train) {
                map.addSource("vol-arcs", { type: "geojson", data: empty });
                map.addLayer({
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
            }
            addVolumeLayers(map, palette, train);
        }
        setLayerVisibility(map, hide, !active);
        setLayerVisibility(map, ["vol-base", "vol-segments", "vol-arcs", "vol-selected", "vol-nodes"], active);
        if (!volume) return;
        const ramp = getVolumeColor(palette, mode, getVolumeStops(volume)), dim = volume.selected !== null;
        if (train && base) {
            map.getSource<maplibre.GeoJSONSource>("vol-base")?.setData({
                type: "FeatureCollection", features: base.features.filter(f => f.geometry.type === "LineString"),
            });
        }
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
        if (train) {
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
            map.setPaintProperty("vol-arcs", "line-color", ramp);
        }
        setVolumeNodes(map, volume);
        map.setPaintProperty("vol-segments", "line-color", volume.percent ? getVolumeColor(palette, mode) : ramp);
        map.setPaintProperty("vol-nodes", "circle-color", [
            "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
            ["get", "selected"], palette.primary.main, ramp,
        ]);
        map.setPaintProperty(
            "vol-nodes", "circle-opacity", dim ? ["case", ["any", ["get", "selected"], [">", ["get", "value"], 0]], 0.95, 0.35] : 0.95
        );
        sync.current?.(volume);
    }, [map, ready, mode, active, train, volume, hide, base, color, palette]);

    useEffect(() => {
        if (!map || !ready || picked === null) return;
        const node = latest()?.selectedNode;
        if (node) map.easeTo({ center: node.coordinates as [number, number], duration: 400 });
    }, [map, ready, picked]);

    useEffect(() => {
        if (!map || !ready || !active) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const pin = new maplibre.Popup({ closeButton: true, closeOnClick: false, offset: 8 });
        const content = document.createElement("div"), detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = popupStyle;
        const layers = train ? ["vol-nodes", "vol-segments", "vol-arcs"] : ["vol-nodes", "vol-segments"];
        let hovered: string | number | undefined;
        const fill = (layer: string, props: Record<string, unknown>, vol: VolumeMap) => {
            if (layer === "vol-nodes") renderVolumePopup(content, detail, kind, props, vol);
            else if (layer === "vol-segments") {
                const from = String(props.from), to = String(props.to);
                if (!train) {
                    const pct = vol.percent && Number(props.pct) > 0 ? ` (${props.pct}%)` : "";
                    detail.textContent = `Load: ${Number(props.value).toLocaleString()}${pct}`;
                    content.replaceChildren(...createCaplet("stop", from), "→ ", ...createCaplet("stop", to), detail);
                } else if (vol.selected !== null) {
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
                detail.textContent = Number(props.value).toLocaleString();
                content.replaceChildren(...createCaplet("station", String(props.from)), "→ ", ...createCaplet("station", String(props.to)), detail);
            }
        };
        pin.on("close", () => { pinned.current = null; });
        sync.current = (vol: VolumeMap) => {
            if (!pinned.current || !pin.isOpen()) return;
            const { layer, key } = pinned.current;
            if (layer === "vol-nodes") {
                const item = vol.nodes.find(n => (train ? n.code : n.id) === key);
                if (item) fill(layer, { ...item, share: item.share ?? -1, selected: item.id === vol.selected }, vol);
                else pin.remove();
            } else if (layer === "vol-segments") {
                const item = vol.segments.find(s => `${s.from}->${s.to}` === key);
                if (item) fill(layer, { ...item, pct: item.pct ?? 0, fpct: item.fpct ?? 0, bpct: item.bpct ?? 0 }, vol);
                else pin.remove();
            } else {
                const item = vol.arcs.find(a => `${a.from}->${a.to}` === key);
                if (item) fill(layer, item, vol);
                else pin.remove();
            }
        };
        const click = (event: maplibre.MapMouseEvent) => {
            const vol = latest(), hit = map.queryRenderedFeatures(event.point, { layers })[0];
            if (!hit) { if (pinned.current) pin.remove(); else if (vol?.selected != null) select(null); return; }
            const props = hit.properties, layer = hit.layer.id;
            const node = train ? props.code : props.id;
            if (layer === "vol-nodes" && (typeof node === "string" || typeof node === "number")) select(node === vol?.selected ? null : node);
            pinned.current = { layer, key: layer === "vol-nodes" ? node : `${props.from}->${props.to}` };
            popup.remove();
            if (vol) fill(layer, props, vol);
            if (pin.isOpen()) pin.setLngLat(event.lngLat);
            else pin.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const hover = (event: maplibre.MapMouseEvent) => {
            const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers })[0];
            const node = feature?.layer.id === "vol-nodes" ? feature.id : undefined;
            if (node !== hovered) {
                if (hovered !== undefined && map.getSource("vol-nodes")) map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: false });
                if (node !== undefined) map.setFeatureState({ source: "vol-nodes", id: node }, { hover: true });
                hovered = node;
            }
            map.getCanvas().style.cursor = feature ? "pointer" : "";
            if (pinned.current) return;
            const vol = latest();
            if (!feature || !vol) { popup.remove(); return; }
            fill(feature.layer.id, feature.properties, vol);
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const key = (event: KeyboardEvent) => {
            if (event.key !== "Escape") return;
            if (pinned.current) pin.remove();
            else if (latest()?.selected != null) select(null);
        };
        window.addEventListener("keydown", key);
        map.on("click", click);
        map.on("mousemove", hover);
        map.on("mouseout", hover);
        return () => {
            pinned.current = null; sync.current = null; popup.remove(); pin.remove();
            window.removeEventListener("keydown", key);
            map.off("click", click); map.off("mousemove", hover); map.off("mouseout", hover);
            if (hovered !== undefined && map.getSource("vol-nodes")) map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, ready, active, kind, train]);
}
