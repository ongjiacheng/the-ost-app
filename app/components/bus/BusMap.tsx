import { useEffect, useEffectEvent, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { operatorMap } from "../../constants";
import { useMapLibre } from "../../hooks/useMapLibre";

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
        map.setPaintProperty("current", "circle-color", ["case", ["==", ["id"], statuses.indexOf("current")], palette.secondary.main, palette.primary.main]);
        const index = statuses.indexOf("next") >= 0 ? statuses.indexOf("next") : statuses.indexOf("current");
        if (route[index]) {
            const b = new maplibre.LngLatBounds([route[index].Longitude, route[index].Latitude], [route[index].Longitude, route[index].Latitude]);
            if (route[index - 1]) b.extend([route[index - 1].Longitude, route[index - 1].Latitude]);
            map.fitBounds(b, { padding: 20, maxZoom: 15, duration: 1000 });
        }
    });

    const { container, map, mapRef, colorMode } = useMapLibre({
        bounds,
        fitBoundsOptions: { padding: 50 },
        dep: bounds,
    });

    useEffect(() => {
        if (!map || mapRef.current !== map || !colorMode) return;
        const color = operatorMap[service.Operator]?.[colorMode] ?? palette.primary.main;
        map.addSource("route", { type: "geojson", data: collection });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": color, "line-width": 4 } });
        const features = route.map((stop, index) => ({
            type: "Feature" as const,
            id: index,
            properties: {
                start: timecodes[stop.Direction]?.find(s => s.code === stop.BusStopCode)?.time?.[route.slice(0, index + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1] ?? 0,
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
                "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], color],
                "circle-radius": ["interpolate", ["linear"], ["zoom"],
                    10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                    16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8]
                ]
            }
        });
        map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        const context = new OffscreenCanvas(32, 32).getContext("2d")!;
        for (const color of [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]) {
            if (map.hasImage(`bus-${color}`)) continue;
            context.clearRect(0, 0, 32, 32);
            context.beginPath();
            context.arc(16, 16, 15, 0, 2 * Math.PI);
            context.fillStyle = color;
            context.fill();
            context.strokeStyle = "#FFF";
            context.lineWidth = 2;
            context.stroke();
            map.addImage(`bus-${color}`, context.getImageData(0, 0, 32, 32), { pixelRatio: 2 });
        }
        map.addLayer({
            id: "buses", type: "symbol", source: "buses",
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true,
                "text-allow-overlap": true, "text-ignore-placement": true,
                "icon-image": "bus-{color}", "text-field": ["get", "type"], "text-size": 7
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
        let hovered: string | number | undefined;
        const click = (event: maplibre.MapLayerMouseEvent) => {
            const start = event.features?.[0]?.properties?.start;
            if (typeof start === "number") onPlay(service.Direction, start);
        };
        const mousemove = (event: maplibre.MapLayerMouseEvent) => {
            const stop = event.features?.[0];
            if (!stop?.properties || stop.id === undefined || hovered === stop.id) return;
            if (hovered !== undefined) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
            hovered = stop.id;
            map.setFeatureState({ source: "stops", id: hovered }, { hover: true });
            const content = document.createElement("div");
            content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";
            const code = document.createElement("strong");
            code.style.cssText = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222";
            code.textContent = stop.properties.code;
            content.replaceChildren(code, stop.properties.name);
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
            map.getCanvas().style.cursor = "pointer";
        };
        const mouseleave = () => {
            if (hovered !== undefined) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
            hovered = undefined;
            popup.remove();
            map.getCanvas().style.cursor = "";
        };
        map.on("click", "stops", click);
        map.on("mousemove", "stops", mousemove);
        map.on("mouseleave", "stops", mouseleave);
        return () => {
            popup.remove();
            map.off("click", "stops", click);
            map.off("mousemove", "stops", mousemove);
            map.off("mouseleave", "stops", mouseleave);
            if (hovered !== undefined && map.getSource("stops")) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, mapRef, collection, route, timecodes, service, onPlay, palette, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map || !route.length) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        const controller = new AbortController();
        async function refresh() {
            try {
                const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
                const frequency = "06:30" <= time && time <= "08:30" ? "AM_Peak_Freq" : time <= "17:00" ? "AM_Offpeak_Freq" : time <= "19:00" ? "PM_Peak_Freq" : "PM_Offpeak_Freq";
                const spacing = 0.75 * Math.min((service[frequency].match(/\d+/g)?.map(Number).reduce((sum, value, _, values) => sum + value / values.length, 0)) ?? 14, 14);
                const dist = route.at(-1)!.Distance;
                const stops = route.slice();
                if (["02099", "03239", "11009", "11379", "22609", "44989", "84299"].includes(stops.at(-1)?.BusStopCode ?? "")) stops.pop();
                const sampled = stops.filter((stop, i) =>
                    i === stops.length - 2 || Math.floor((dist - stop.Distance) / spacing) != Math.floor((dist - stops.at(i - 1)!.Distance) / spacing)
                );

                const arrivals = await Promise.allSettled(sampled.map(stop =>
                    fetch(`/api/bus-arrival?BusStopCode=${stop.BusStopCode}&ServiceNo=${stop.ServiceNo}${stop.ServiceSuffix}`, { signal: controller.signal })
                        .then(response => {
                            if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                            return response.json() as Promise<BusArrivalType>;
                        })
                        .catch(error => {
                            if (!controller.signal.aborted) console.error(`Failed to fetch bus arrivals for ${stop.BusStopCode}`, error);
                            throw error;
                        })
                ));

                if (!active || !map || mapRef.current !== map) return;
                const unique: { coordinates: [number, number]; color: string; type: string; sources: Set<number> }[] = [];
                arrivals.forEach((arrival, source) => {
                    const svc = arrival.status === "fulfilled" ? arrival.value?.Services?.[0] : undefined;
                    [svc?.NextBus, svc?.NextBus2, svc?.NextBus3].forEach(bus => {
                        if (!bus) return;
                        const [lng, lat] = [parseFloat(bus.Longitude), parseFloat(bus.Latitude)];
                        const color = bus.Load === "SEA" ? palette.success.main
                            : bus.Load === "SDA" ? palette.warning.main
                                : bus.Load === "LSD" ? palette.error.main
                                    : palette.text.disabled;
                        if (!lng || !lat) return;
                        const match = unique.find(u => !u.sources.has(source) && Math.hypot(u.coordinates[0] - lng, u.coordinates[1] - lat) < 0.001);
                        if (match) match.sources.add(source);
                        else unique.push({ coordinates: [lng, lat], color, type: bus.Type, sources: new Set([source]) });
                    });
                });

                (map.getSource("buses") as maplibre.GeoJSONSource).setData({
                    type: "FeatureCollection",
                    features: unique.map(({ coordinates, color, type }) => ({
                        type: "Feature" as const,
                        properties: { color, type },
                        geometry: { type: "Point" as const, coordinates }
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

    useEffect(() => {
        if (map && mapRef.current === map) highlight(map);
    }, [map, mapRef, statuses]);

    return (
        <MapView containerRef={container} sx={{ flex: { md: 1 }, minWidth: 0, width: "100%", aspectRatio: { xs: "16 / 9", md: "auto" } }} />
    );
}
