import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useColorScheme } from "@mui/material/styles";
import type { FeatureCollection, Position } from "geojson";
import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { buildTrainFeatures } from "../lib/geometry";

maplibre.setWorkerUrl(workerUrl);

export const SINGAPORE_BOUNDS: [[number, number], [number, number]] = [[103.600, 1.235], [104.045, 1.475]];

type MapOptions = {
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
}: MapOptions = {}) {
    const container = useRef<HTMLDivElement>(null), ref = useRef<maplibre.Map | null>(null);
    const [map, setMap] = useState<maplibre.Map | null>(null);
    const { mode: scheme, systemMode } = useColorScheme(), mode = scheme === "system" ? systemMode : scheme;
    const load = useEffectEvent((instance: maplibre.Map, theme: "light" | "dark") => onLoad?.(instance, theme));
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
            observer.disconnect(); clearTimeout(timer); cleanup?.();
            ref.current = null; setMap(null); instance?.remove();
        };
    }, [mode, disabled, dep]);

    return { container, map, ref, mode };
}

export function useNodeMap(
    id: string, center: Position | undefined, network: FeatureCollection,
    init: (map: maplibre.Map, mode: "light" | "dark") => string
) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>();
    const state = useMapLibre({
        center: center as [number, number] | undefined, zoom: 17, disabled: !center, dep: id,
        onLoad: (map, mode) => {
            let disposed = false;
            document.fonts.load("700 40px Inter", "NS12345").catch(() => {}).then(() => {
                if (disposed) return;
                map.addSource("network", {
                    type: "geojson", data: { type: "FeatureCollection", features: network.features.filter(f => f.geometry.type === "LineString") },
                });
                setSource(map.getSource<maplibre.GeoJSONSource>(init(map, mode)));
            });
            return () => { disposed = true; setSource(undefined); };
        },
    });
    return { ...state, source };
}

export function useTrainAnimation(
    map: maplibre.Map | null, enabled: boolean, trips: Parameters<typeof buildTrainFeatures>[0],
    tracks: Record<string, Position[]>, suspended?: Set<string>
) {
    useEffect(() => {
        if (!enabled || !trips.length) return;
        const source = map?.getSource<maplibre.GeoJSONSource>("trains");
        if (!source) return;
        const update = () => source.setData({
            type: "FeatureCollection", features: buildTrainFeatures(trips, tracks, Date.now() / 1000, suspended),
        });
        update();
        const timer = setInterval(update, 100);
        return () => clearInterval(timer);
    }, [map, enabled, trips, tracks, suspended]);
}
