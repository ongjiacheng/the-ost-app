import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import { useColorMode } from "./useColorMode";

maplibre.setWorkerUrl(workerUrl);

export const DEFAULT_SINGAPORE_BOUNDS: [[number, number], [number, number]] = [[103.600, 1.235], [104.045, 1.475]];

export type UseMapLibreOptions = {
    bounds?: maplibre.LngLatBoundsLike;
    center?: maplibre.LngLatLike;
    zoom?: number;
    fitBoundsOptions?: maplibre.FitBoundsOptions;
    disabled?: boolean;
    dep?: unknown;
    onLoad?: (map: maplibre.Map, colorMode: "light" | "dark") => void | (() => void);
};

export function useMapLibre({ bounds, center, zoom, fitBoundsOptions = { padding: 20 }, disabled = false, dep, onLoad}: UseMapLibreOptions = {}) {
    const container = useRef<HTMLDivElement>(null);
    const mapRef = useRef<maplibre.Map | null>(null);
    const [map, setMap] = useState<maplibre.Map | null>(null);
    const colorMode = useColorMode();
    const load = useEffectEvent((instance: maplibre.Map, mode: "light" | "dark") => onLoad?.(instance, mode));
    const options = useEffectEvent(() => ({ bounds: bounds ?? DEFAULT_SINGAPORE_BOUNDS, center, zoom, fitBoundsOptions}));

    useEffect(() => {
        if (!colorMode || disabled || !container.current) return;
        const cfg = options();
        const instance = new maplibre.Map({
            container: container.current,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`,
            attributionControl: {
                compact: true,
                customAttribution: '© <a href="https://datamall.lta.gov.sg" target="_blank" rel="noopener noreferrer">LTA DataMall</a>',
            },
            ...(cfg.center !== undefined
                ? { center: cfg.center, zoom: cfg.zoom ?? 15 }
                : { bounds: cfg.bounds, fitBoundsOptions: cfg.fitBoundsOptions }),
        });
        mapRef.current = instance;
        instance.addControl(new maplibre.ScaleControl(), "top-right");
        instance.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        instance.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        instance.addControl(new maplibre.FullscreenControl({ container: container.current }), "top-right");

        let cleanup: void | (() => void);
        instance.once("load", () => {
            instance.getContainer().querySelector<HTMLElement>(".maplibregl-compact-show > .maplibregl-ctrl-attrib-button")?.click();
            if (mapRef.current === instance) {
                setMap(instance);
                cleanup = load(instance, colorMode);
            }
        });

        return () => {
            cleanup?.();
            mapRef.current = null;
            setMap(null);
            instance.remove();
        };
    }, [colorMode, disabled, dep]);

    return { container, map, mapRef, colorMode };
}
