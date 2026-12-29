import { useEffect, useEffectEvent, useMemo } from "react";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import VolumeOverlay from "../VolumeOverlay";
import { useMapLibre } from "../../hooks/useMapLibre";
import { busOccupancyMap, busOperatorMap, formatBusArrival, formatBusMeta, sampleBusStops, stitchBusArrivals } from "../../lib/bus";
import { addBusShape, createStopCaplet, popupStyle } from "../../lib/map";
import { percentColorExpr, volumeColorExpr, type VolumeMapDataType } from "../../lib/volume";

import type { FeatureCollection, LineString } from "geojson";
import type { BusArrivalType, BusServiceType, BusStopType, StatusType, TimecodeType } from "../../types";

export type BusMapProps = {
    service: BusServiceType;
    network: FeatureCollection<LineString>;
    route: BusStopType[];
    timecodes: Partial<Record<number, TimecodeType[]>>;
    statuses: StatusType[];
    onPlay: (direction: number, start: number) => void;
    volume?: VolumeMapDataType | null;
    onSelect?: (id: number | null) => void;
    onFlow?: (flow: "from" | "to") => void;
};

export default function BusMap({ service, network: collection, route, timecodes, statuses, onPlay, volume, onSelect, onFlow }: BusMapProps) {
    const { palette } = useTheme();
    const bounds = useMemo(() => {
        const b = new maplibre.LngLatBounds();
        route.forEach(stop => b.extend([stop.Longitude, stop.Latitude]));
        collection.features.forEach(f => f.geometry.coordinates.forEach(c => b.extend(c as [number, number])));
        return b;
    }, [collection, route]);

    const highlight = useEffectEvent((map: maplibre.Map) => {
        if (!map.getLayer("current") || volume) return;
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
        map.addSource("vol-segments", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
            id: "vol-segments", type: "line", source: "vol-segments",
            layout: { visibility: "none", "line-cap": "round", "line-join": "round" },
            paint: {
                "line-color": palette.text.disabled,
                "line-width": ["interpolate", ["linear"], ["zoom"],
                    10, ["+", 2.5, ["*", ["get", "ratio"], 5.5]],
                    16, ["+", 4, ["*", ["get", "ratio"], 9]],
                ],
                "line-opacity": ["case", [">", ["get", "value"], 0], 0.9, 0.25],
            },
        });
        map.addSource("vol-nodes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        map.addLayer({
            id: "vol-selected", type: "circle", source: "vol-nodes", filter: ["==", ["get", "selected"], true],
            layout: { visibility: "none" },
            paint: {
                "circle-color": palette.primary.main, "circle-opacity": 0.25,
                "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 14, 16, 20],
            },
        });
        map.addLayer({
            id: "vol-nodes", type: "circle", source: "vol-nodes",
            layout: { visibility: "none" },
            paint: {
                "circle-color": palette.text.disabled,
                "circle-radius": ["interpolate", ["linear"], ["zoom"],
                    10, ["case", ["get", "selected"], 9, ["boolean", ["feature-state", "hover"], false], 8, ["+", 4, ["*", ["get", "ratio"], 5]]],
                    16, ["case", ["get", "selected"], 14, ["boolean", ["feature-state", "hover"], false], 12, ["+", 6, ["*", ["get", "ratio"], 8]]],
                ],
                "circle-stroke-width": ["case", ["get", "selected"], 3, 1.5],
                "circle-stroke-color": palette.background.paper,
            },
        });
        highlight(map);
        return () => {
            ["vol-nodes", "vol-selected", "vol-segments", "buses", "stops", "current", "route"].forEach(id => {
                if (map.getLayer(id)) map.removeLayer(id);
            });
            ["vol-nodes", "vol-segments", "buses", "stops", "route"].forEach(id => {
                if (map.getSource(id)) map.removeSource(id);
            });
        };
    }, [map, ref, collection, route, service.Operator, timecodes, palette, mode]);

    useEffect(() => {
        if (!map || ref.current !== map || !mode || !map.getSource("vol-nodes")) return;
        const active = Boolean(volume);
        for (const id of ["route", "stops", "current", "buses"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "none" : "visible");
        }
        for (const id of ["vol-segments", "vol-selected", "vol-nodes"]) {
            if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", active ? "visible" : "none");
        }
        if (!volume) return;
        const colors = {
            disabled: palette.grey[mode === "dark" ? 700 : 400], info: palette.info.main,
            success: palette.success.main, warning: palette.warning.main, error: palette.error.main,
        };
        const ramp = volumeColorExpr(volume.scale, colors);
        const dim = volume.selected !== null;
        (map.getSource("vol-segments") as maplibre.GeoJSONSource).setData({
            type: "FeatureCollection",
            features: volume.segments.map((seg, i) => ({
                type: "Feature", id: i, geometry: { type: "LineString", coordinates: seg.coordinates },
                properties: {
                    from: seg.from, to: seg.to, fromName: seg.fromName, toName: seg.toName,
                    value: seg.value, ratio: seg.value / volume.maxSegment, pct: seg.pct ?? 0,
                },
            })),
        });
        (map.getSource("vol-nodes") as maplibre.GeoJSONSource).setData({
            type: "FeatureCollection",
            features: volume.nodes.map(node => ({
                type: "Feature", id: node.id, geometry: { type: "Point", coordinates: node.coordinates },
                properties: {
                    id: node.id, code: node.code, name: node.name, boardings: node.boardings, alightings: node.alightings,
                    value: node.value, ratio: node.id === volume.selected ? 1 : node.value / volume.maxNode,
                    share: node.share ?? -1, selected: node.id === volume.selected,
                },
            })),
        });
        map.setPaintProperty("vol-segments", "line-color", volume.percent ? percentColorExpr(colors) : ramp);
        map.setPaintProperty("vol-nodes", "circle-color", [
            "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"],
            ["get", "selected"], palette.primary.main, ramp,
        ]);
        map.setPaintProperty(
            "vol-nodes", "circle-opacity", dim ? ["case", ["any", ["get", "selected"], [">", ["get", "value"], 0]], 0.95, 0.35] : 0.95
        );
    }, [map, ref, mode, volume, palette]);

    const active = Boolean(volume);
    useEffect(() => {
        if (!map || ref.current !== map || bounds.isEmpty()) return;
        const frame = requestAnimationFrame(() => { map.resize(); map.fitBounds(bounds, { padding: 50, duration: 300 }); });
        return () => cancelAnimationFrame(frame);
    }, [map, ref, bounds, active]);

    useEffect(() => {
        if (!volume || volume.selected === null || !onSelect) return;
        const key = (e: KeyboardEvent) => { if (e.key === "Escape") onSelect(null); };
        window.addEventListener("keydown", key);
        return () => window.removeEventListener("keydown", key);
    }, [volume, onSelect]);

    useEffect(() => {
        if (!map || ref.current !== map) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div"), detail = document.createElement("em");
        detail.style.display = "block";
        content.style.cssText = popupStyle;
        let pointer: maplibre.MapMouseEvent | undefined, hovered: string | number | undefined;
        const active = Boolean(volume);
        const source = active ? "vol-nodes" : "stops";
        const click = (event: maplibre.MapMouseEvent) => {
            if (active) {
                const hit = map.queryRenderedFeatures(event.point, { layers: ["vol-nodes"] })[0];
                const id = hit?.properties?.id;
                if (typeof id === "number") onSelect?.(id === volume?.selected ? null : id);
                else if (volume?.selected !== null) onSelect?.(null);
            } else {
                const hit = map.queryRenderedFeatures(event.point, { layers: ["stops"] })[0];
                const start = hit?.properties?.start;
                if (typeof start === "number") onPlay(service.Direction, start);
            }
        };
        const hover = (event: maplibre.MapMouseEvent) => {
            const layers = active ? ["vol-nodes", "vol-segments"] : ["buses", "stops"];
            const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers })[0];
            const node = feature?.layer.id === source ? feature.id : undefined;
            if (node !== hovered) {
                if (hovered !== undefined && map.getSource(source)) map.setFeatureState({ source, id: hovered }, { hover: false });
                if (node !== undefined) map.setFeatureState({ source, id: node }, { hover: true });
                hovered = node;
            }
            map.getCanvas().style.cursor = node !== undefined ? "pointer" : "";
            if (!feature) { popup.remove(); return; }
            const props = feature.properties;
            if (active && volume) {
                if (feature.layer.id === "vol-nodes") {
                    if (volume.selectedNode && !props.selected) {
                        const first = volume.flow === "from" ? volume.selectedNode.code : props.code;
                        const second = volume.flow === "from" ? props.code : volume.selectedNode.code;
                        const pct = props.share >= 0 ? ` (${Math.round(props.share * 100)}%)` : "";
                        detail.textContent = `${Number(props.value).toLocaleString()} commuters${pct}`;
                        content.replaceChildren(createStopCaplet(first), "→ ", createStopCaplet(second), `\n${props.name}`, detail);
                    } else if (props.selected) {
                        detail.textContent = `${volume.flow === "from" ? "Board" : "Alight"}: ${Number(props.value).toLocaleString()}`;
                        content.replaceChildren(createStopCaplet(props.code), props.name, detail);
                    } else {
                        const b = Number(props.boardings).toLocaleString(), a = Number(props.alightings).toLocaleString();
                        detail.textContent = `Board: ${b} | Alight: ${a}`;
                        content.replaceChildren(createStopCaplet(props.code), props.name, detail);
                    }
                } else {
                    const pct = volume.percent && props.pct > 0 ? ` (${props.pct}%)` : "";
                    detail.textContent = `Load: ${Number(props.value).toLocaleString()}${pct}`;
                    content.replaceChildren(createStopCaplet(props.from), "→ ", createStopCaplet(props.to), detail);
                }
            } else if (feature.layer.id === "buses") {
                const info = formatBusMeta(props.type, props.load);
                detail.textContent = `Arrives ${formatBusArrival(props.eta, Date.now())}`;
                content.replaceChildren(info ? `${info}\n` : "", "Next ", createStopCaplet(props.code), props.name, detail);
            } else if (node !== undefined) content.replaceChildren(createStopCaplet(props.code), props.name);
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
        };
        const move = (event: maplibre.MapMouseEvent) => hover(pointer = event);
        const out = (event: maplibre.MapMouseEvent) => { pointer = undefined; hover(event); };
        const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
        map.on("click", click);
        map.on("mousemove", move);
        map.on("mouseout", out);
        return () => {
            clearInterval(timer); popup.remove();
            map.off("click", click); map.off("mousemove", move); map.off("mouseout", out);
            if (hovered !== undefined && map.getSource(source)) map.setFeatureState({ source, id: hovered }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, ref, collection, route, timecodes, service, onPlay, onSelect, volume, palette, mode]);

    useEffect(() => {
        if (!map || ref.current !== map || !route.length || volume) return;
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
    }, [map, ref, collection, route, service, palette, mode, volume]);

    useEffect(() => { if (map && ref.current === map) highlight(map); }, [map, ref, statuses]);
    return (
        <MapView containerRef={container} sx={{ flex: { md: 1 } }}>
            {volume && onFlow && onSelect && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={() => onSelect(null)} />}
        </MapView>
    );
}
