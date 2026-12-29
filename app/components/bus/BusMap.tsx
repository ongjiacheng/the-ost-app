import { useEffect, useEffectEvent, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { useMapLibre } from "../../hooks/useMapLibre";
import { busOccupancyMap, busOperatorMap, formatBusArrival, formatBusMeta, sampleBusStops, stitchBusArrivals } from "../../lib/bus";
import { addBusShape, createStopCaplet, popupStyle } from "../../lib/map";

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

    const { container, map, ref, mode } = useMapLibre({ bounds, fitBoundsOptions: { padding: 50 }, dep: bounds });

    useEffect(() => {
        if (!map || ref.current !== map || !mode) return;
        const color = busOperatorMap[service.Operator]?.[mode] ?? palette.primary.main;
        map.addSource("route", { type: "geojson", data: collection });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 4 } });
        const features = route.map((stop, index) => ({
            type: "Feature" as const, id: index,
            properties: {
                start: timecodes[stop.Direction]?.find(item => item.code === stop.BusStopCode)?.time?.[
                    route.slice(0, index + 1).filter(item => item.BusStopCode === stop.BusStopCode).length - 1
                ] ?? 0,
                code: stop.BusStopCode, name: stop.BusStopName,
            },
            geometry: { type: "Point" as const, coordinates: [stop.Longitude, stop.Latitude] },
        }));
        map.addSource("stops", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
            id: "current", type: "circle", source: "stops", filter: ["==", ["id"], -1],
            paint: { "circle-color": palette.primary.light, "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 16, 12] },
        });
        map.addLayer({
            id: "stops", type: "circle", source: "stops",
            paint: {
                "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"], color],
                "circle-radius": ["interpolate", ["linear"], ["zoom"],
                    10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                    16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8],
                ],
            },
        });
        map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        addBusShape(map, [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]);
        map.addLayer({
            id: "buses", type: "symbol", source: "buses",
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                "icon-image": "bus-{color}", "text-field": ["get", "type"], "text-size": 10, "text-offset": [0, -0.1],
            },
            paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] },
        });
        highlight(map);
        return () => {
            ["buses", "stops", "current", "route"].forEach(id => { if (map.getLayer(id)) map.removeLayer(id); });
            ["buses", "stops", "route"].forEach(id => { if (map.getSource(id)) map.removeSource(id); });
        };
    }, [map, ref, collection, route, service.Operator, timecodes, palette, mode]);

    useEffect(() => {
        if (!map || ref.current !== map) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div"), detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = popupStyle;
        let pointer: maplibre.MapMouseEvent | undefined, hovered: string | number | undefined;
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
            if (!feature) { popup.remove(); return; }
            const { type, load, code, name, eta } = feature.properties;
            if (feature.layer.id === "buses") {
                const info = formatBusMeta(type, load);
                detail.textContent = `Arrives ${formatBusArrival(eta, Date.now())}`;
                content.replaceChildren(info ? `${info}\n` : "", "Next ", createStopCaplet(code), name, detail);
            } else if (stop !== undefined) content.replaceChildren(createStopCaplet(code), name);
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const move = (event: maplibre.MapMouseEvent) => hover(pointer = event);
        const out = (event: maplibre.MapMouseEvent) => { pointer = undefined; hover(event); };
        const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
        map.on("click", "stops", click);
        map.on("mousemove", move);
        map.on("mouseout", out);
        return () => {
            clearInterval(timer); popup.remove();
            map.off("click", "stops", click); map.off("mousemove", move); map.off("mouseout", out);
            if (hovered !== undefined && map.getSource("stops")) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, ref, collection, route, timecodes, service, onPlay, palette, mode]);

    useEffect(() => {
        if (!map || ref.current !== map || !route.length) return;
        let active = true, timer: ReturnType<typeof setTimeout>;
        const controller = new AbortController(), stops = route.toSorted((a, b) => a.StopSequence - b.StopSequence);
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
                if (!active || !map || ref.current !== map || arrivals.every(item => item.status === "rejected")) return;
                (map.getSource("buses") as maplibre.GeoJSONSource).setData({
                    type: "FeatureCollection",
                    features: stitchBusArrivals(
                        stops, sampled, arrivals.map(item => item.status === "fulfilled" ? item.value : undefined), service
                    ).map(bus => ({
                        type: "Feature" as const, geometry: { type: "Point" as const, coordinates: [bus.lng, bus.lat] },
                        properties: {
                            color: busOccupancyMap[bus.load] ? palette[busOccupancyMap[bus.load].color].main : palette.text.disabled,
                            type: bus.type, load: bus.load, code: bus.code, name: bus.name, eta: bus.eta,
                        },
                    })),
                });
            } catch (error) { if (active) console.error("Failed to update bus positions", error); }
            finally { if (active) timer = setTimeout(refresh, 20_000); }
        }
        void refresh();
        return () => { active = false; controller.abort(); clearTimeout(timer); };
    }, [map, ref, collection, route, service, palette, mode]);

    useEffect(() => { if (map && ref.current === map) highlight(map); }, [map, ref, statuses]);
    return <MapView containerRef={container} sx={{ flex: { md: 1 } }} />;
}
