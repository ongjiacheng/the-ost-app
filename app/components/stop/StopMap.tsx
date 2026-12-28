import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { lineMap } from "../../constants";
import { useMapLibre } from "../../hooks/useMapLibre";
import { slugifyStation } from "../../lib/format";

import type { FeatureCollection, Position } from "geojson";
import type { BusArrivalType } from "../../types";

export type StopMapProps = {
    stop: { code: string; name: string; coordinates?: Position };
    network: FeatureCollection;
    services: BusArrivalType["Services"] | undefined;
};

export default function StopMap({ stop, network, services }: StopMapProps) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>();
    const navigate = useNavigate();
    const { palette } = useTheme();

    const { container } = useMapLibre({
        center: stop.coordinates as [number, number] | undefined,
        zoom: 17,
        disabled: !stop.coordinates,
        dep: stop.code,
        onLoad: map => {
            const text = document.createElement("span");
            text.style.color = "#222";
            const badge = document.createElement("strong");
            const label = document.createTextNode("");
            text.append(badge, label);
            const popup = new maplibre.Popup({ closeButton: false }).setDOMContent(text);
            let disposed = false;

            document.fonts.load("700 40px Inter", "NS12345").catch(() => {}).then(() => {
                if (disposed) return;
                map.addSource("network", {
                    type: "geojson",
                    data: { type: "FeatureCollection", features: network.features.filter(feature => feature.geometry.type === "LineString") },
                });
                map.addLayer({
                    id: "before",
                    type: "line",
                    source: "network",
                    filter: ["==", ["get", "beforeStop"], true],
                    layout: { "line-cap": "round" },
                    paint: { "line-color": "#A1D242", "line-width": 4, "line-opacity": 0.1, "line-dasharray": [0, 2] },
                });
                map.addLayer({
                    id: "after",
                    type: "line",
                    source: "network",
                    filter: ["==", ["get", "beforeStop"], false],
                    paint: { "line-color": "#A1D242", "line-width": 4 },
                });
                map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
                const ctx = new OffscreenCanvas(150, 60).getContext("2d")!;
                for (const color of [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]) {
                    ctx.clearRect(0, 0, 32, 32);
                    ctx.beginPath();
                    ctx.arc(16, 16, 15, 0, 2 * Math.PI);
                    ctx.fillStyle = color;
                    ctx.fill();
                    ctx.strokeStyle = "#FFF";
                    ctx.lineWidth = 2;
                    ctx.stroke();
                    map.addImage(`bus-${color}`, ctx.getImageData(0, 0, 32, 32), { pixelRatio: 2 });
                }
                map.addLayer({
                    id: "buses",
                    type: "symbol",
                    source: "buses",
                    layout: {
                        "icon-allow-overlap": true,
                        "icon-ignore-placement": true,
                        "text-allow-overlap": true,
                        "text-ignore-placement": true,
                        "icon-image": "bus-{color}",
                        "text-field": ["get", "service"],
                        "text-size": ["step", ["length", ["get", "service"]], 7, 3, 6, 4, 4.5],
                    },
                    paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] },
                });
                ctx.font = "700 40px Inter, sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                for (const key of ["station", "stop"] as const) {
                    const id = `${key}s`;
                    const features = network.features.filter(feature => feature.properties?.[key] != null);
                    for (const { properties } of features) {
                        const code = properties![key];
                        if (map.hasImage(`${key}-${code}`)) continue;
                        const prefix = properties!.lineCode;
                        ctx.clearRect(0, 0, 150, 60);
                        ctx.beginPath();
                        ctx.roundRect(0, 0, 150, 60, key === "stop" ? 16 : { x: 15, y: 30 });
                        ctx.fillStyle = key === "stop" ? "#A1D242" : lineMap[prefix]?.light ?? palette.primary.main;
                        ctx.fill();
                        ctx.fillStyle = key === "stop" || ["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF";
                        ctx.fillText(String(code).replace(/^([A-Z]{2})(?=\d)/, "$1 "), 75, 30, 134);
                        map.addImage(`${key}-${code}`, ctx.getImageData(0, 0, 150, 60), { pixelRatio: 4 });
                    }
                    map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                    map.addLayer({
                        id,
                        type: "symbol",
                        source: id,
                        layout: {
                            "icon-allow-overlap": true,
                            "icon-ignore-placement": true,
                            "icon-image": `${key}-{${key}}`,
                            "icon-offset": key === "station" ? ["array", "number", 2, ["get", "offset"]] : [0, 0],
                        },
                    }, "buses");
                }
                setSource(map.getSource<maplibre.GeoJSONSource>("buses")!);
                const layers = ["before", "after", "buses", "stations", "stops"];
                map.on("mousemove", layers, event => {
                    const data = event.features?.[0]?.properties;
                    if (!data) return;
                    map.getCanvas().style.cursor = data.stop ? "" : "pointer";
                    const code = data.stop ?? data.station;
                    badge.style.cssText = data.station
                        ? `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;white-space:nowrap;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:0.375em / 50%;line-height:1.5;margin-right:4px;background:${lineMap[data.lineCode].light};color:${["CC", "CR", "CP"].includes(data.lineCode) ? "#222" : "#FFF"}`
                        : data.stop ? "font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222" : "";
                    badge.textContent = String(code ?? "").replace(/^([A-Z]{2})(?=\d)/, "$1 ");
                    label.data = data.service ?? data.name ?? "";
                    popup.setOffset(10).setLngLat(event.lngLat).addTo(map);
                });
                map.on("mouseleave", layers, () => {
                    map.getCanvas().style.cursor = "";
                    popup.remove();
                });
                map.on("click", layers, event => {
                    const data = event.features?.[0]?.properties;
                    if (!data) return;
                    if (data.station) navigate(`/station/${slugifyStation(data.name)}`);
                    else if (data.service) navigate(`/bus/${data.service}`);
                });
            });

            return () => {
                disposed = true;
                setSource(undefined);
                popup.remove();
            };
        },
    });

    useEffect(() => {
        if (!source) return;
        const colors: Record<string, string> = { SEA: palette.success.main, SDA: palette.warning.main, LSD: palette.error.main };
        const features: FeatureCollection["features"] = [];
        for (const service of services ?? []) {
            for (const bus of [service.NextBus, service.NextBus2, service.NextBus3]) {
                const lng = Number(bus?.Longitude), lat = Number(bus?.Latitude);
                if (!lng || !lat || Math.abs(lng) > 180 || Math.abs(lat) > 90) continue;
                features.push({
                    type: "Feature",
                    geometry: { type: "Point", coordinates: [lng, lat] },
                    properties: { color: colors[bus.Load] ?? palette.text.disabled, service: String(service.ServiceNo) },
                });
            }
        }
        source.setData({ type: "FeatureCollection", features });
    }, [source, services, palette]);

    if (!stop.coordinates) {
        return (
            <Paper role="region" aria-label="Map" sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320 }}>
                <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
            </Paper>
        );
    }

    return <MapView containerRef={container} sx={{ minHeight: 320 }} />;
}
