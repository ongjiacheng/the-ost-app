import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import { useColorMode } from "./useColorMode";

maplibre.setWorkerUrl(workerUrl);

export const SINGAPORE_BOUNDS: [[number, number], [number, number]] = [[103.600, 1.235], [104.045, 1.475]];

export type UseMapLibreOptions = {
    bounds?: maplibre.LngLatBoundsLike;
    center?: maplibre.LngLatLike;
    zoom?: number;
    fitBoundsOptions?: maplibre.FitBoundsOptions;
    disabled?: boolean;
    dep?: unknown;
    onLoad?: (map: maplibre.Map, mode: "light" | "dark") => void | (() => void);
};

export function useMapLibre({
    bounds, center, zoom, fitBoundsOptions: fit = { padding: 20 }, disabled = false, dep, onLoad,
}: UseMapLibreOptions = {}) {
    const container = useRef<HTMLDivElement>(null), ref = useRef<maplibre.Map | null>(null);
    const [map, setMap] = useState<maplibre.Map | null>(null);
    const mode = useColorMode();
    const load = useEffectEvent((instance: maplibre.Map, scheme: "light" | "dark") => onLoad?.(instance, scheme));
    const options = useEffectEvent(() => ({ bounds: bounds ?? SINGAPORE_BOUNDS, center, zoom, fit }));

    useEffect(() => {
        const el = container.current;
        if (!mode || disabled || !el) return;
        let instance: maplibre.Map | undefined, cleanup: void | (() => void), timer: ReturnType<typeof setTimeout> | undefined;
        let loaded = false, retried = false;
        const style = `https://tiles.openfreemap.org/styles/${mode === "dark" ? "dark" : "positron"}`;
        const init = () => {
            if (instance || !el.clientWidth || !el.clientHeight) return;
            const cfg = options();
            instance = new maplibre.Map({
                container: el, style,
                attributionControl: {
                    compact: true,
                    customAttribution: '© <a href="https://datamall.lta.gov.sg" target="_blank" rel="noopener noreferrer">LTA DataMall</a>',
                },
                ...(cfg.center !== undefined ? { center: cfg.center, zoom: cfg.zoom ?? 15 } : { bounds: cfg.bounds, fitBoundsOptions: cfg.fit }),
            });
            ref.current = instance;
            instance.addControl(new maplibre.ScaleControl(), "top-right");
            instance.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
            instance.addControl(
                new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right"
            );
            instance.addControl(new maplibre.FullscreenControl({ container: el }), "top-right");
            instance.on("error", () => {
                if (loaded || retried || ref.current !== instance) return;
                retried = true;
                timer = setTimeout(() => { if (!loaded && ref.current === instance) instance.setStyle(style); }, 1000);
            });
            instance.once("load", () => {
                loaded = true;
                clearTimeout(timer);
                instance!.getContainer().querySelector<HTMLElement>(".maplibregl-compact-show > .maplibregl-ctrl-attrib-button")?.click();
                if (ref.current === instance) { setMap(instance); cleanup = load(instance, mode); }
            });
        };
        const observer = new ResizeObserver(() => { if (instance) instance.resize(); else init(); });
        observer.observe(el);
        init();
        return () => {
            observer.disconnect();
            clearTimeout(timer);
            cleanup?.();
            ref.current = null;
            setMap(null);
            instance?.remove();
        };
    }, [mode, disabled, dep]);

    return { container, map, ref, mode };
}
