import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import busType from "../../assets/bus_type.json";
import MapView from "../MapView";
import VolumeOverlay from "../volume/VolumeOverlay";
import { useMapLibre } from "../../hooks/useMapLibre";
import { useNodeVolumeMap } from "../../hooks/useNodeVolumeMap";
import { busLoadMap, formatBusArrival, formatBusMeta } from "../../lib/bus";
import { slugifyStation } from "../../lib/format";
import { addBusShape, addCapletShape, createCaplet, popupStyle } from "../../lib/map";

import type { FeatureCollection, Position } from "geojson";
import type { VolumeMapDataType } from "../../lib/volume";
import type { BusArrivalType } from "../../types";

const hide = ["buses", "stops", "stations"], dim = { id: "after", base: 1 };

export type StopMapProps = {
    stop: { code: string; name: string; coordinates?: Position };
    network: FeatureCollection;
    services: BusArrivalType["Services"] | undefined;
    volume?: VolumeMapDataType | null;
    focus?: string | null;
    onFlow?: (flow: "from" | "to") => void;
    onClose?: () => void;
};

export default function StopMap({ stop, network, services, volume, focus, onFlow, onClose }: StopMapProps) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>(), navigate = useNavigate(), { palette } = useTheme();
    const active = useRef(Boolean(volume));
    useEffect(() => { active.current = Boolean(volume); }, [volume]);
    const { container, map, mode } = useMapLibre({
        center: stop.coordinates as [number, number] | undefined, zoom: 17, disabled: !stop.coordinates, dep: stop.code,
        onLoad: map => {
            const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
            detail.style.display = "block";
            content.style.cssText = popupStyle;
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 10 });
            let pointer: maplibre.MapMouseEvent | undefined, timer: ReturnType<typeof setInterval> | undefined, disposed = false;
            document.fonts.load("700 40px Inter", "NS12345").catch(() => {}).then(() => {
                if (disposed) return;
                map.addSource("network", {
                    type: "geojson", data: { type: "FeatureCollection", features: network.features.filter(f => f.geometry.type === "LineString") },
                });
                map.addLayer({
                    id: "before", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], true], layout: { "line-cap": "round" },
                    paint: { "line-color": "#A1D242", "line-width": 4, "line-opacity": 0.1, "line-dasharray": [0, 2] },
                });
                map.addLayer({
                    id: "after", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], false],
                    paint: { "line-color": "#A1D242", "line-width": 4 },
                });
                map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
                addBusShape(map, [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled], 68);
                map.addLayer({
                    id: "buses", type: "symbol", source: "buses",
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                        "icon-image": "bus-{color}", "text-field": ["get", "service"], "text-size": 10, "text-offset": [0, -0.1],
                    },
                    paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] },
                });
                for (const key of ["station", "stop"] as const) {
                    const id = `${key}s`, features = network.features.filter(f => f.properties?.[key] != null);
                    addCapletShape(map, features, key, palette.primary.main);
                    map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                    map.addLayer({
                        id, type: "symbol", source: id,
                        layout: {
                            "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": `${key}-{${key}}`,
                            "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0],
                        },
                    }, "buses");
                }
                setSource(map.getSource<maplibre.GeoJSONSource>("buses")!);
                const layers = ["buses", "stations", "stops", "before", "after"];
                const hover = (event: maplibre.MapMouseEvent) => {
                    if (active.current) { popup.remove(); return; }
                    const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, { layers })[0];
                    const data = feature?.properties;
                    if (!data) { map.getCanvas().style.cursor = ""; popup.remove(); return; }
                    map.getCanvas().style.cursor = data.stop ? "" : "pointer";
                    if (feature.layer.id === "buses") {
                        const info = formatBusMeta(data.type, data.load);
                        identifier.textContent = `${
                            busType.find(item => item.services.flat().includes(String(data.service)))?.type ?? "Bus"
                        } ${data.service}`;
                        detail.textContent = Number.isFinite(data.eta) ? `Arrives ${formatBusArrival(data.eta, Date.now())}` : "";
                        content.replaceChildren(identifier, info ? `\n${info}` : "", ...(detail.textContent ? [detail] : []));
                    } else {
                        content.replaceChildren(
                            ...(data.station ? createCaplet("station", String(data.station))
                                : data.stop ? createCaplet("stop", String(data.stop)) : []),
                            data.service ?? data.name ?? "",
                        );
                    }
                    popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                };
                map.on("mousemove", event => hover(pointer = event));
                map.on("mouseout", event => { pointer = undefined; hover(event); });
                timer = setInterval(() => { if (pointer && popup.isOpen() && !active.current) hover(pointer); }, 1000);
                map.on("click", layers, event => {
                    if (active.current) return;
                    const data = event.features?.[0]?.properties;
                    if (data?.station) navigate(`/station/${slugifyStation(data.name)}`);
                    else if (data?.service) navigate(`/bus/${data.service}`);
                });
            });
            return () => { disposed = true; clearInterval(timer); setSource(undefined); popup.remove(); };
        },
    });

    useNodeVolumeMap({ map, ready: Boolean(source), mode, kind: "stop", center: stop.coordinates, volume, focus, hide, dim, maxZoom: 15 });

    useEffect(() => {
        if (!source || volume) return;
        const features: FeatureCollection["features"] = [];
        for (const service of services ?? []) {
            for (const bus of [service.NextBus, service.NextBus2, service.NextBus3]) {
                const lng = Number(bus?.Longitude), lat = Number(bus?.Latitude);
                if (!lng || !lat || Math.abs(lng) > 180 || Math.abs(lat) > 90) continue;
                features.push({
                    type: "Feature", geometry: { type: "Point", coordinates: [lng, lat] },
                    properties: {
                        color: busLoadMap[bus.Load] ? palette[busLoadMap[bus.Load].color].main : palette.text.disabled,
                        service: String(service.ServiceNo), type: bus.Type, load: bus.Load, eta: Date.parse(bus.EstimatedArrival),
                    },
                });
            }
        }
        source.setData({ type: "FeatureCollection", features });
    }, [source, services, palette, volume]);

    if (!stop.coordinates) {
        return (
            <Paper role="region" aria-label="Map" sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320 }}>
                <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
            </Paper>
        );
    }
    return (
        <MapView containerRef={container}>
            {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
        </MapView>
    );
}
