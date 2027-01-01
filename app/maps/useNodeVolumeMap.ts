import { useEffect, useRef } from "react";
import { useTheme } from "@mui/material/styles";
import type { Position } from "geojson";
import * as maplibre from "maplibre-gl";
import { addVolumeLayers, getVolumeColor, setLayerVisibility, setVolumeNodes } from "./layers";
import { popupStyle, renderVolumePopup } from "./popups";
import type { NodeKind } from "../lib/transport";
import type { VolumeMap } from "../lib/volume/types";

export function useNodeVolumeMap({
    map, ready, mode, kind, center, volume, focus, hide, dim, maxZoom,
}: {
    map: maplibre.Map | null | undefined;
    ready: boolean;
    mode: "light" | "dark" | undefined;
    kind: NodeKind;
    center: Position | undefined;
    volume: VolumeMap | null | undefined;
    focus: string | null | undefined;
    hide: string[];
    dim: { id: string; base: number };
    maxZoom: number;
}) {
    const { palette } = useTheme(), latest = useRef(volume), zoomed = useRef(false);
    const pinned = useRef<string | null>(null), sync = useRef<((vol: VolumeMap | null) => void) | null>(null);
    const active = Boolean(volume);

    useEffect(() => { latest.current = volume; }, [volume]);

    useEffect(() => {
        if (!map || !ready || !mode) return;
        if (!map.getSource("vol-nodes")) addVolumeLayers(map, palette);
        setLayerVisibility(map, hide, !active);
        if (map.getLayer(dim.id)) map.setPaintProperty(dim.id, "line-opacity", active ? 0.25 : dim.base);
        setLayerVisibility(map, ["vol-selected", "vol-nodes"], active);
        if (!volume) {
            sync.current?.(null);
            if (zoomed.current && center) {
                zoomed.current = false;
                map.flyTo({ center: center as [number, number], zoom: 17, duration: 400 });
            }
            return;
        }
        const points = setVolumeNodes(map, volume, focus);
        map.setPaintProperty("vol-nodes", "circle-color", [
            "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
            ["get", "selected"], palette.primary.main, getVolumeColor(palette, mode, volume.scale),
        ]);
        sync.current?.(volume);
        if (!zoomed.current && points.length > 1) {
            const bounds = new maplibre.LngLatBounds();
            for (const node of points) bounds.extend(node.coordinates as [number, number]);
            if (!bounds.isEmpty()) { zoomed.current = true; map.fitBounds(bounds, { padding: 48, maxZoom, duration: 400 }); }
        }
    }, [map, ready, mode, active, volume, focus, palette, center, hide, dim, maxZoom]);

    useEffect(() => {
        if (!map || !ready || !active) return;
        const content = document.createElement("div"), detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = popupStyle;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
        const pin = new maplibre.Popup({ closeButton: true, closeOnClick: false, offset: 10 });
        let hovered: string | number | undefined;
        const fill = (props: Record<string, unknown>, vol: VolumeMap) => renderVolumePopup(content, detail, kind, props, vol);
        pin.on("close", () => { pinned.current = null; });
        sync.current = vol => {
            if (!vol) { pin.remove(); return; }
            if (!pinned.current || !pin.isOpen()) return;
            const item = vol.nodes.find(n => n.code === pinned.current);
            if (item) fill({ ...item, share: item.share ?? -1, selected: item.id === vol.selected }, vol);
            else pin.remove();
        };
        const hover = (event: maplibre.MapMouseEvent) => {
            const vol = latest.current;
            if (hovered !== undefined && map.getSource("vol-nodes")) {
                map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: false });
                hovered = undefined;
            }
            const hit = event.type === "mouseout" || !vol ? undefined : map.queryRenderedFeatures(event.point, { layers: ["vol-nodes"] })[0];
            if (hit?.id !== undefined) { hovered = hit.id; map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: true }); }
            map.getCanvas().style.cursor = hit ? "pointer" : "";
            if (pinned.current) return;
            if (!hit || !vol) { popup.remove(); return; }
            fill(hit.properties, vol);
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const click = (event: maplibre.MapMouseEvent) => {
            const vol = latest.current;
            if (!vol) return;
            const hit = map.queryRenderedFeatures(event.point, { layers: ["vol-nodes"] })[0];
            if (!hit) { if (pinned.current) pin.remove(); return; }
            pinned.current = String(hit.properties.code);
            popup.remove();
            fill(hit.properties, vol);
            if (pin.isOpen()) pin.setLngLat(event.lngLat);
            else pin.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const esc = (event: KeyboardEvent) => { if (event.key === "Escape" && pinned.current) pin.remove(); };
        window.addEventListener("keydown", esc);
        map.on("mousemove", hover);
        map.on("mouseout", hover);
        map.on("click", click);
        return () => {
            pinned.current = null; sync.current = null; popup.remove(); pin.remove();
            window.removeEventListener("keydown", esc);
            map.off("mousemove", hover); map.off("mouseout", hover); map.off("click", click);
            if (hovered !== undefined && map.getSource("vol-nodes")) map.setFeatureState({ source: "vol-nodes", id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, ready, active, kind]);

    useEffect(() => {
        if (!map || !volume || !focus) return;
        const target = volume.nodes.find(node => node.code === focus && node.coordinates.length === 2);
        if (target) map.easeTo({ center: target.coordinates as [number, number], zoom: Math.max(map.getZoom(), 14), duration: 400 });
    }, [map, volume, focus]);
}
