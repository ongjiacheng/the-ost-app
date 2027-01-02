import { useEffect, useEffectEvent } from "react";
import * as maplibre from "maplibre-gl";
import { busLoadMap, busTypeMap, formatBusArrival, getBusType } from "../lib/bus";
import { buildCaplets, common, stopColors, type NodeKind } from "../lib/transport";
import { formatClock } from "../lib/time";
import type { VolumeMap } from "../lib/volume";

export const popupStyle = `max-width:200px;font-size:12px;line-height:1.2;color:${common.black};white-space:pre-line;text-align:center`;

export type PopupParts = { content: HTMLElement; identifier: HTMLElement; detail: HTMLElement };
type Hit = ReturnType<maplibre.Map["queryRenderedFeatures"]>[number];
type Options = {
    layers: string[];
    highlight?: string;
    target?: string;
    render: (parts: PopupParts, hit: Hit) => boolean;
    hover?: (map: maplibre.Map, hit?: Hit) => void;
    click: (hit: Hit, point: maplibre.LngLat) => void;
};

export function useMapPopup(map: maplibre.Map | null, enabled: boolean, options: Options) {
    const settings = useEffectEvent(() => options);
    useEffect(() => {
        if (!map || !enabled) return;
        const parts = { content: document.createElement("div"), identifier: document.createElement("strong"), detail: document.createElement("em") };
        parts.detail.style.display = "block";
        parts.content.style.cssText = popupStyle;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 }).setDOMContent(parts.content);
        let pointer: maplibre.MapMouseEvent | undefined, hovered: Hit | undefined;
        const highlight = (hit?: Hit) => {
            if (hit?.id === hovered?.id) return;
            if (hovered && map.getSource(hovered.source)) map.removeFeatureState({ source: hovered.source, id: hovered.id }, "hover");
            if (hit) map.setFeatureState({ source: hit.source, id: hit.id }, { hover: true });
            hovered = hit;
        };
        const hover = (event?: maplibre.MapMouseEvent) => {
            pointer = event;
            const { layers, highlight: layer, render } = settings();
            const hit = event && map.queryRenderedFeatures(event.point, { layers })[0];
            settings().hover?.(map, hit);
            highlight(hit?.layer.id === layer ? hit : undefined);
            map.getCanvas().style.cursor = hit && render(parts, hit) ? "pointer" : "";
            if (!hit || !event) popup.remove();
            else popup.setLngLat(event.lngLat).addTo(map);
        };
        const click = (event: maplibre.MapMouseEvent) => {
            const { target, layers, click } = settings();
            const hit = map.queryRenderedFeatures(event.point, { layers: target ? [target] : layers })[0];
            if (hit) click(hit, event.lngLat);
        };
        const out = () => hover();
        const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
        map.on("mousemove", hover);
        map.on("mouseout", out);
        map.on("click", click);
        return () => {
            clearInterval(timer);
            map.off("mousemove", hover); map.off("mouseout", out); map.off("click", click);
            highlight(); popup.remove(); map.getCanvas().style.cursor = "";
        };
    }, [map, enabled]);
}

export function createCaplet(key: NodeKind, codes: string) {
    const base = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;"
        + "width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;line-height:1.5";
    if (key === "stop") {
        const caplet = document.createElement("strong");
        caplet.style.cssText = `${base};border-radius:4px;margin-right:4px;background:${stopColors.bgcolor};color:${stopColors.color}`;
        caplet.textContent = codes;
        return [caplet];
    }
    return buildCaplets(codes).map(({ label, joined, borderRadius: radius, bgcolor, color }, i, list) => {
        const caplet = document.createElement("strong");
        caplet.textContent = label;
        if (bgcolor) caplet.style.cssText = [
            `${base};white-space:nowrap;border-radius:${radius};margin-right:${!joined || i === list.length - 1 ? "4px" : "1px"}`,
            `background:${bgcolor};color:${color}`,
        ].join(";");
        return caplet;
    });
}

export function renderNodePopup({ content }: PopupParts, kind: NodeKind, code: string, name: string, detail?: HTMLElement) {
    content.replaceChildren(...createCaplet(kind, code), name, ...(detail ? [detail] : []));
}

export function renderBusPopup({ content, identifier, detail }: PopupParts, props: Record<string, string | number>) {
    const type = String(props.type), load = String(props.load);
    const info = [
        busTypeMap[type] && `${busTypeMap[type]}${type === "BD" ? "" : " Deck"}`,
        busLoadMap[load] && `${busLoadMap[load].label} Load`,
    ].filter(Boolean).join(" | ");
    detail.textContent = Number.isFinite(props.eta) ? `Arrives ${formatBusArrival(Number(props.eta), Date.now())}` : "";
    if (props.service) {
        identifier.textContent = `${getBusType(String(props.service))?.type ?? "Bus"} ${props.service}`;
        content.replaceChildren(identifier, info ? `\n${info}` : "", ...(detail.textContent ? [detail] : []));
    } else content.replaceChildren(info ? `${info}\n` : "", "Next ", ...createCaplet("stop", String(props.code)), String(props.name), detail);
}

export function renderTrainPopup({ content, identifier, detail }: PopupParts, props: Record<string, string | number>) {
    const now = Date.now() / 1000, departing = now < Number(props.departure);
    const seconds = Math.max(0, Math.ceil(Number(departing ? props.departure : props.arrival) - now));
    identifier.textContent = String(props.run);
    detail.textContent = `${departing ? "Departs" : "Arrives"} ${formatClock(seconds)}`;
    const match = /^([A-Z]{2}(?:\d+|[A-Z]))\s+(.+)$/.exec(String(props.name));
    content.replaceChildren(identifier, "\nto ", ...(match ? [...createCaplet("station", match[1]), match[2]] : [String(props.name)]), detail);
}

export function renderVolumePopup(content: HTMLElement, detail: HTMLElement, kind: NodeKind, props: Record<string, unknown>, vol: VolumeMap) {
    const code = String(props.code), codes = String(props.codes ?? props.code), name = String(props.name);
    if (vol.selectedNode && !props.selected) {
        const first = vol.flow === "from" ? vol.selectedNode.code : code;
        const second = vol.flow === "from" ? code : vol.selectedNode.code;
        const pct = Number(props.share) >= 0 ? ` (${Math.round(Number(props.share) * 100)}%)` : "";
        detail.textContent = `${Number(props.value).toLocaleString()}${pct}`;
        content.replaceChildren(...createCaplet(kind, first), "→ ", ...createCaplet(kind, second), `\n${name}`, detail);
    } else if (props.selected || props.boardings === undefined) {
        detail.textContent = `${vol.flow === "from" ? "Board" : "Alight"}: ${Number(props.value).toLocaleString()}`;
        content.replaceChildren(...createCaplet(kind, codes), name, detail);
    } else {
        detail.textContent = `Board: ${Number(props.boardings).toLocaleString()} | Alight: ${Number(props.alightings).toLocaleString()}`;
        content.replaceChildren(...createCaplet(kind, codes), name, detail);
    }
}
