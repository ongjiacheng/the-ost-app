import { useEffect, useEffectEvent, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { occupancyMap, operatorMap, typeMap } from "../../constants";
import { useMapLibre } from "../../hooks/useMapLibre";
import { formatArrival, sampleBusStops, stitchBusArrivals } from "../../lib/bus";
import { createStopCaplet } from "../../lib/map";

import type { FeatureCollection, LineString } from "geojson";
import type { BusArrivalType, BusServiceType, BusStopType, StatusType, TimecodeType } from "../../types";

export type BusMapProps = {
    service: BusServiceType;
    network: FeatureCollection<LineString>;
    route: BusStopType[];
    timecodes: Partial<Record<number, TimecodeType[]>>;
    statuses: StatusType[];
    onPlay: (direction: number, start: number) => void;
};

export default function BusMap({ service, network: collection, route, timecodes, statuses, onPlay }: BusMapProps) {
    const { palette } = useTheme();
    const bounds = useMemo(() => {
        const b = new maplibre.LngLatBounds();
        route.forEach(stop => b.extend([stop.Longitude, stop.Latitude]));
        collection.features.forEach(f => f.geometry.coordinates.forEach(c => b.extend(c as [number, number])));
        return b;
    }, [collection, route]);

    const highlight = useEffectEvent((map: maplibre.Map) => {
        if (!map.getLayer("current")) return;
        map.setFilter("current", ["in", ["id"], ["literal", [statuses.indexOf("current"), statuses.indexOf("next")]]]);
        map.setPaintProperty("current", "circle-color", [
            "case", ["==", ["id"], statuses.indexOf("current")], palette.secondary.main, palette.primary.main,
        ]);
        const index = statuses.indexOf("next") >= 0 ? statuses.indexOf("next") : statuses.indexOf("current");
        if (route[index]) {
            const b = new maplibre.LngLatBounds([route[index].Longitude, route[index].Latitude], [route[index].Longitude, route[index].Latitude]);
            if (route[index - 1]) b.extend([route[index - 1].Longitude, route[index - 1].Latitude]);
            map.fitBounds(b, { padding: 20, maxZoom: 15, duration: 1000 });
        }
    });

    const { container, map, mapRef, colorMode } = useMapLibre({ bounds, fitBoundsOptions: { padding: 50 }, dep: bounds});

    useEffect(() => {
        if (!map || mapRef.current !== map || !colorMode) return;
        const color = operatorMap[service.Operator]?.[colorMode] ?? palette.primary.main;
        map.addSource("route", { type: "geojson", data: collection });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 4 } });
        const features = route.map((stop, index) => ({
            type: "Feature" as const,
            id: index,
            properties: {
                start: timecodes[stop.Direction]?.find(s => s.code === stop.BusStopCode)?.time?.[
                    route.slice(0, index + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1
                ] ?? 0,
                code: stop.BusStopCode,
                name: stop.BusStopName
            },
            geometry: { type: "Point" as const, coordinates: [stop.Longitude, stop.Latitude] }
        }));
        map.addSource("stops", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
            id: "current", type: "circle", source: "stops", filter: ["==", ["id"], -1],
            paint: { "circle-color": palette.primary.light, "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 16, 12] }
        });
        map.addLayer({
            id: "stops", type: "circle", source: "stops",
            paint: {
                "circle-color": [
                    "case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], color,
                ],
                "circle-radius": ["interpolate", ["linear"], ["zoom"],
                    10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                    16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8]
                ]
            }
        });
        map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        const context = new OffscreenCanvas(48, 32).getContext("2d")!;
        for (const color of [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]) {
            if (map.hasImage(`bus-${color}`)) continue;
            context.clearRect(0, 0, 48, 32);
            context.beginPath();
            context.roundRect(1, 1, 46, 30, 8);
            context.fillStyle = color;
            context.fill();
            context.strokeStyle = "#FFF";
            context.lineWidth = 2;
            context.stroke();
            map.addImage(`bus-${color}`, context.getImageData(0, 0, 48, 32), { pixelRatio: 2 });
        }
        map.addLayer({
            id: "buses", type: "symbol", source: "buses",
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true,
                "text-allow-overlap": true, "text-ignore-placement": true,
                "icon-image": "bus-{color}", "text-field": ["get", "type"], "text-size": 10, "text-offset": [0, -0.1]
            },
            paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] }
        });
        highlight(map);
        return () => {
            ["buses", "stops", "current", "route"].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); });
            ["buses", "stops", "route"].forEach(id => { if (map.getSource(id)) map.removeSource(id); });
        };
    }, [map, mapRef, collection, route, service.Operator, timecodes, palette, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div");
        const detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";
        let pointer: maplibre.MapMouseEvent | undefined;
        let hovered: string | number | undefined;
        const click = (event: maplibre.MapLayerMouseEvent) => {
            const start = event.features?.[0]?.properties?.start;
            if (typeof start === "number") onPlay(service.Direction, start);
        };
        const hover = (event: maplibre.MapMouseEvent) => {
            const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers: ["buses", "stops"] })[0];
            const stop = feature?.layer.id === "stops" ? feature.id : undefined;
            if (stop !== hovered) {
                if (hovered !== undefined && map.getSource("stops")) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
                if (stop !== undefined) map.setFeatureState({ source: "stops", id: stop }, { hover: true });
                hovered = stop;
            }
            map.getCanvas().style.cursor = stop !== undefined ? "pointer" : "";
            if (!feature) {
                popup.remove();
                return;
            }
            const { type, load, code, name, eta } = feature.properties;
            if (feature.layer.id === "buses") {
                const info = [
                    typeMap[type] && `${typeMap[type]}${type === "BD" ? "" : " Deck"}`,
                    occupancyMap[load] && `${occupancyMap[load]} Load`,
                ].filter(Boolean).join(" | ");
                detail.textContent = `Arrives ${formatArrival(eta, Date.now())}`;
                content.replaceChildren(info ? `${info}\n` : "", "Next ", createStopCaplet(code), name, detail);
            } else if (stop !== undefined) {
                content.replaceChildren(createStopCaplet(code), name);
            }
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const move = (event: maplibre.MapMouseEvent) => hover(pointer = event);
        const out = (event: maplibre.MapMouseEvent) => {
            pointer = undefined;
            hover(event);
        };
        const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
        map.on("click", "stops", click);
        map.on("mousemove", move);
        map.on("mouseout", out);
        return () => {
            clearInterval(timer);
            popup.remove();
            map.off("click", "stops", click);
            map.off("mousemove", move);
            map.off("mouseout", out);
            if (hovered !== undefined && map.getSource("stops")) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, mapRef, collection, route, timecodes, service, onPlay, palette, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map || !route.length) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        const controller = new AbortController();
        const stops = route.toSorted((a, b) => a.StopSequence - b.StopSequence);
        async function refresh() {
            try {
                const sampled = sampleBusStops(stops, service);
                const arrivals = await Promise.allSettled(sampled.map(stop =>
                    fetch(
                        `/api/bus-arrival?BusStopCode=${stop.BusStopCode}&ServiceNo=${stop.ServiceNo}${stop.ServiceSuffix}`,
                        { signal: controller.signal }
                    )
                        .then(response => {
                            if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                            return response.json() as Promise<BusArrivalType>;
                        })
                        .catch(error => {
                            if (!controller.signal.aborted) console.error(`Failed to fetch bus arrivals for ${stop.BusStopCode}`, error);
                            throw error;
                        })
                ));
                if (!active || !map || mapRef.current !== map || arrivals.every(item => item.status === "rejected")) return;

                (map.getSource("buses") as maplibre.GeoJSONSource).setData({
                    type: "FeatureCollection",
                    features: stitchBusArrivals(
                        stops, sampled, arrivals.map(item => item.status === "fulfilled" ? item.value : undefined), service
                    ).map(bus => ({
                        type: "Feature" as const,
                        properties: {
                            color: bus.load === "SEA" ? palette.success.main
                                : bus.load === "SDA" ? palette.warning.main
                                    : bus.load === "LSD" ? palette.error.main : palette.text.disabled,
                            type: bus.type,
                            load: bus.load,
                            code: bus.code,
                            name: bus.name,
                            eta: bus.eta
                        },
                        geometry: { type: "Point" as const, coordinates: [bus.lng, bus.lat] }
                    }))
                });
            } catch (error) {
                if (active) console.error("Failed to update bus positions", error);
            } finally {
                if (active) timer = setTimeout(refresh, 20_000);
            }
        }
        void refresh();
        return () => {
            active = false;
            controller.abort();
            clearTimeout(timer);
        };
    }, [map, mapRef, collection, route, service, palette, colorMode]);

    useEffect(() => { if (map && mapRef.current === map) highlight(map); }, [map, mapRef, statuses]);

    return (
        <MapView containerRef={container} sx={{ flex: { md: 1 } }} />
    );
}
