import { useEffect, useEffectEvent } from "react";
import * as maplibre from "maplibre-gl";
import { popupStyle, type PopupParts } from "./popups";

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
