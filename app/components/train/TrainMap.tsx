import { useEffect, useState } from "react";
import { useNavigate, useRevalidator } from "react-router";
import { useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { useMapLibre } from "../../hooks/useMapLibre";
import { addTrainShape, createStationCaplet, interpolateTrainLocation, popupStyle } from "../../lib/map";
import { formatClock } from "../../lib/time";
import { trainCrowdMap, trainLineMap, trainLines } from "../../lib/train";

import type { FeatureCollection, Position } from "geojson";
import type { TrainCrowdType, TrainTripType } from "../../types";

export type TrainMapProps = {
    line?: string;
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: { id: string; start: number; stops: TrainTripType["stops"]; lineCode: string; name: string; run: number; }[];
};

export default function TrainMap({ line, network, tracks, trips }: TrainMapProps) {
    const navigate = useNavigate(), { revalidate } = useRevalidator(), { palette } = useTheme();
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});

    useEffect(() => {
        const controller = new AbortController();
        const query = new URLSearchParams((line ? [line] : Object.keys(trainLines)).map(code => ["Line", code]));
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            try {
                const response = await fetch(`/api/train-crowd?${query}`, { signal: controller.signal });
                if (!controller.signal.aborted) setCrowd(response.ok ? await response.json() : {});
            } catch { if (!controller.signal.aborted) setCrowd({}); }
            if (!controller.signal.aborted) timer = setTimeout(refresh, 600_000 - Date.now() % 600_000);
        }
        refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [line]);

    useEffect(() => { const timer = setInterval(revalidate, 55 * 60_000); return () => clearInterval(timer); }, [revalidate]);

    const { container, map } = useMapLibre({
        onLoad: (instance, mode) => {
            if (line) {
                const bounds = new maplibre.LngLatBounds();
                for (const { geometry } of network.features) if (geometry.type === "Point") bounds.extend(geometry.coordinates as [number, number]);
                if (!bounds.isEmpty()) instance.fitBounds(bounds, { padding: 32, duration: 0 });
            }
            const color: maplibre.ExpressionSpecification = [
                "to-color",
                ["get", ["get", "lineCode"], ["literal", Object.fromEntries(Object.entries(trainLineMap).map(([code, c]) => [code, c[mode]]))]],
            ];
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
            const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
            detail.style.display = "block";
            content.style.cssText = popupStyle;
            let pointer: maplibre.MapMouseEvent | undefined, hovered: string | number | undefined;
            for (const id of ["network", "trains"]) {
                instance.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features: [] }, generateId: id === "network" });
            }
            instance.addLayer({
                id: "network", type: "line", source: "network", filter: ["==", ["geometry-type"], "LineString"],
                layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": color, "line-width": 4 },
            });
            instance.addLayer({
                id: "stations", type: "circle", source: "network", filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-stroke-width": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 0, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 0, 4],
                    ],
                    "circle-stroke-color": [
                        "match", ["feature-state", "crowd"], "l", palette.success[mode], "m", palette.warning[mode],
                        "h", palette.error[mode], palette.grey[mode === "dark" ? 700 : 400],
                    ],
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"], color,
                    ],
                    "circle-radius": ["interpolate", ["linear"], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8],
                    ],
                },
            });
            addTrainShape(instance, mode);
            instance.addLayer({
                id: "trains", type: "symbol", source: "trains",
                layout: {
                    "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "train-{lineCode}",
                    "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport",
                },
            });
            function hover(event: maplibre.MapMouseEvent) {
                const feature = event.type === "mouseout"
                    ? undefined : instance.queryRenderedFeatures(event.point, { layers: ["trains", "stations"] })[0];
                const station = feature?.layer.id === "stations" ? feature.id : undefined;
                if (station !== hovered) {
                    if (hovered !== undefined) instance.removeFeatureState({ source: "network", id: hovered }, "hover");
                    if (station !== undefined) instance.setFeatureState({ source: "network", id: station }, { hover: true });
                    hovered = station;
                }
                instance.getCanvas().style.cursor = station !== undefined ? "pointer" : "";
                if (!feature) { popup.remove(); return; }
                const { run, name, stationCodes, departure, arrival } = feature.properties;
                if (feature.layer.id === "trains") {
                    const now = Date.now() / 1000, departing = now < departure;
                    const seconds = Math.max(0, Math.ceil((departing ? departure : arrival) - now));
                    detail.textContent = `${departing ? "Departs" : "Arrives"} ${formatClock(seconds)}`;
                    identifier.textContent = String(run);
                    const match = /^([A-Z]{2}(?:\d+|[A-Z]))\s+(.+)$/.exec(name);
                    content.replaceChildren(identifier, "\nto ", ...(match ? [...createStationCaplet(match[1]), match[2]] : [name]), detail);
                } else if (station !== undefined) {
                    const level: TrainCrowdType["CrowdLevel"] = instance.getFeatureState({ source: "network", id: station }).crowd ?? "NA";
                    detail.textContent = level === "NA" ? "Crowd Unavailable" : `${trainCrowdMap[level].label} Crowd`;
                    content.replaceChildren(...createStationCaplet(stationCodes ?? ""), name, detail);
                }
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(instance);
            }
            instance.on("mousemove", event => hover(pointer = event));
            instance.on("mouseout", event => { pointer = undefined; hover(event); });
            const timer = setInterval(() => { if (pointer && popup.isOpen()) hover(pointer); }, 1000);
            instance.on("click", "stations", event => {
                const slug = event.features?.[0]?.properties?.slug;
                if (slug) navigate(`/station/${slug}`);
            });
            return () => { clearInterval(timer); popup.remove(); };
        },
    });

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network) return;
        map.removeFeatureState({ source: "network" });
        map.getSource<maplibre.GeoJSONSource>("network")?.setData(network);
    }, [map, network]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.network) return;
        for (const [id, { properties, geometry }] of network.features.entries()) {
            if (geometry.type === "Point" && properties) {
                map.setFeatureState({ source: "network", id }, { crowd: crowd[properties.code]?.CrowdLevel ?? "NA" });
            }
        }
    }, [map, network, crowd]);

    useEffect(() => {
        if (!map?.getStyle()?.sources?.trains) return;
        const source = map.getSource<maplibre.GeoJSONSource>("trains")!;
        function update() {
            const now = Date.now() / 1000, features: FeatureCollection["features"] = [];
            for (const { id, start, run, name, lineCode: prefix, stops } of trips) {
                const pos = interpolateTrainLocation(stops, tracks, now - start);
                if (!pos) continue;
                features.push({
                    type: "Feature", id, geometry: { type: "Point", coordinates: pos.coordinates },
                    properties: { run, name, lineCode: prefix, departure: start + pos.departure, arrival: start + pos.arrival, bearing: pos.bearing },
                });
            }
            source.setData({ type: "FeatureCollection", features });
        }
        update();
        const timer = setInterval(update, 100);
        return () => clearInterval(timer);
    }, [map, trips, tracks]);

    return <MapView containerRef={container} />;
}
