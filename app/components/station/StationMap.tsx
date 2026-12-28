import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import { lineMap, lines } from "../../constants";
import { useMapLibre } from "../../hooks/useMapLibre";
import { interpolateTrain } from "../../lib/rail";

import type { FeatureCollection, Position } from "geojson";

export type StationMapProps = {
    station: {
        name: string;
        codes: string[];
        coordinates?: Position;
        platformGroups: { coordinates: Position; labels: { lineCode: string; label: string }[] }[];
    };
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: { lineCode: string; name: string; stops: [string, number, number][]; runs: [number, number][] }[];
};

export default function StationMap({ station, network, tracks, trips }: StationMapProps) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>();
    const navigate = useNavigate();
    const { palette } = useTheme();

    const { container } = useMapLibre({
        center: station.coordinates as [number, number] | undefined,
        zoom: 17,
        disabled: !station.coordinates,
        dep: station.name,
        onLoad: (map, mode) => {
            const colors = Object.fromEntries(Object.entries(lineMap).map(([code, value]) => [code, value[mode]]));
            const content = document.createElement("div");
            const identifier = document.createElement("strong");
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false }).setDOMContent(content);
            const detail = document.createElement("em");
            detail.style.display = "block";
            let pointer: maplibre.MapMouseEvent | undefined;
            let timer: ReturnType<typeof setInterval>;
            let disposed = false;

            document.fonts.load("700 40px Inter", "NS12345").catch(() => {}).then(() => {
                if (disposed) return;
                map.addSource("network", {
                    type: "geojson",
                    data: { type: "FeatureCollection", features: network.features.filter(feature => feature.geometry.type === "LineString") },
                });
                map.addLayer({
                    id: "network",
                    type: "line",
                    source: "network",
                    paint: {
                        "line-color": ["to-color", ["get", ["get", "lineCode"], ["literal", colors]], palette.primary.main],
                        "line-width": 4,
                        "line-opacity": 0.82,
                    },
                });
                const ctx = new OffscreenCanvas(150, 60).getContext("2d")!;
                ctx.fillStyle = "#F8D45E";
                ctx.beginPath();
                ctx.roundRect(0, 0, 36, 36, 8);
                ctx.fill();
                map.addImage("exit", ctx.getImageData(0, 0, 36, 36), { pixelRatio: 2 });
                map.addSource("exits", {
                    type: "geojson",
                    data: { type: "FeatureCollection", features: network.features.filter(feature => feature.properties?.exit != null) },
                });
                map.addLayer({
                    id: "exits",
                    type: "symbol",
                    source: "exits",
                    layout: {
                        "icon-allow-overlap": true,
                        "icon-ignore-placement": true,
                        "text-allow-overlap": true,
                        "text-ignore-placement": true,
                        "icon-image": "exit",
                        "text-field": ["get", "exit"],
                        "text-size": 10,
                    },
                    paint: { "text-color": "#222" },
                });
                ctx.font = "700 40px Inter, sans-serif";
                ctx.textAlign = "center";
                ctx.textBaseline = "middle";
                for (const key of ["stop", "station"] as const) {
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
                    });
                }
                map.addSource("platforms", {
                    type: "geojson",
                    data: {
                        type: "FeatureCollection",
                        features: station.platformGroups.map(({ coordinates, labels }, index) => {
                            const badge = new OffscreenCanvas(labels.length * 40 - 4, 36).getContext("2d")!;
                            badge.font = "20px sans-serif";
                            badge.textAlign = "center";
                            badge.textBaseline = "middle";
                            labels.forEach(({ lineCode, label }, i) => {
                                const x = i * 40 + 18;
                                badge.beginPath();
                                badge.arc(x, 18, 18, 0, 2 * Math.PI);
                                badge.fillStyle = lineMap[lineCode]?.light ?? palette.primary.main;
                                badge.fill();
                                badge.fillStyle = ["CC", "CR", "CP"].includes(lineCode) ? "#222" : "#FFF";
                                badge.fillText(label, x, 18, 30);
                            });
                            map.addImage(`platform-${index}`, badge.getImageData(0, 0, badge.canvas.width, 36), { pixelRatio: 2 });
                            return {
                                type: "Feature" as const,
                                geometry: { type: "Point" as const, coordinates },
                                properties: { index, station: true, stationCodes: station.codes.join(" "), name: station.name },
                            };
                        }),
                    },
                });
                map.addLayer({
                    id: "platforms",
                    type: "symbol",
                    source: "platforms",
                    layout: {
                        "icon-allow-overlap": true,
                        "icon-ignore-placement": true,
                        "icon-image": "platform-{index}",
                    },
                });
                map.addSource("trains", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
                ctx.beginPath();
                ctx.setTransform(2, 0, 0, 2, 28, 28);
                ctx.strokeStyle = "#FFF";
                const half = 15 * Math.tan(20 * Math.PI / 180);
                ctx.moveTo(0, -10);
                ctx.lineTo(half, 5);
                ctx.lineTo(-half, 5);
                ctx.closePath();
                for (const { prefixes: [code] } of Object.values(lines)) {
                    ctx.clearRect(-14, -14, 28, 28);
                    ctx.fillStyle = colors[code];
                    ctx.fill();
                    ctx.stroke();
                    map.addImage(`train-${code}`, ctx.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
                }
                map.addLayer({
                    id: "trains",
                    type: "symbol",
                    source: "trains",
                    layout: {
                        "icon-allow-overlap": true,
                        "icon-ignore-placement": true,
                        "icon-image": "train-{lineCode}",
                        "icon-rotate": ["get", "bearing"],
                        "icon-rotation-alignment": "map",
                        "icon-pitch-alignment": "viewport",
                    },
                });
                setSource(map.getSource<maplibre.GeoJSONSource>("trains")!);

                const hover = (event: maplibre.MapMouseEvent) => {
                    const feature = event.type === "mouseout" ? undefined : map.queryRenderedFeatures(event.point, {
                        layers: ["trains", "platforms", "stops", "stations"],
                    })[0];
                    const data = feature?.properties;
                    map.getCanvas().style.cursor = data?.stop || data?.slug ? "pointer" : "";
                    if (feature?.layer.id === "trains") {
                        const { run, name, departure, arrival } = feature.properties;
                        const now = Date.now() / 1000;
                        const departing = now < departure;
                        const seconds = Math.max(0, Math.ceil((departing ? departure : arrival) - now));
                        content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";
                        identifier.textContent = String(run);
                        detail.textContent = `${departing ? "Departs" : "Arrives"} ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
                        content.replaceChildren(identifier, ` to ${name}`, detail);
                        popup.setOffset(8);
                    } else if (data?.stop || data?.station) {
                        content.style.cssText = "color:#222";
                        content.replaceChildren();
                        for (const id of (data.stop ?? data.stationCodes).split(/\s+/)) {
                            const label = document.createElement("strong");
                            label.textContent = id.replace(/^([A-Z]{2})(?=\d)/, "$1 ");
                            const prefix = id.slice(0, 2);
                            if (data.stop) label.style.cssText = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222";
                            else if (lineMap[prefix]) label.style.cssText = `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;white-space:nowrap;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:0.375em / 50%;line-height:1.5;margin-right:4px;background:${lineMap[prefix].light};color:${["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"}`;
                            content.append(label);
                        }
                        content.append(data.name);
                        popup.setOffset(10);
                    } else return popup.remove();
                    popup.setLngLat(event.lngLat).addTo(map);
                };
                map.on("mousemove", event => hover(pointer = event));
                map.on("mouseout", event => {
                    pointer = undefined;
                    hover(event);
                });
                timer = setInterval(() => {
                    if (pointer && popup.isOpen()) hover(pointer);
                }, 1000);
                map.on("click", ["trains", "platforms", "stops", "stations"], event => {
                    const data = event.features?.[0]?.properties;
                    if (data?.stop) navigate(`/stop/${data.stop}`);
                    else if (data?.slug) navigate(`/station/${data.slug}`);
                });
            });

            return () => {
                disposed = true;
                clearInterval(timer);
                setSource(undefined);
                popup.remove();
            };
        },
    });

    useEffect(() => {
        if (!source || !trips.length) return;
        const runs = trips.flatMap(({ runs, stops, lineCode, name }) =>
            runs.map(([start, run]) => ({ start, run, name, stops, lineCode }))
        ).sort((a, b) => a.start - b.start);
        const timer = setInterval(() => {
            const now = Date.now() / 1000;
            const features: FeatureCollection["features"] = [];
            for (const { start, run, name, lineCode, stops } of runs) {
                if (start > now) break;
                const pos = interpolateTrain(stops, tracks, now - start);
                if (!pos) continue;
                features.push({
                    type: "Feature",
                    properties: {
                        run,
                        name,
                        lineCode,
                        departure: start + pos.departure,
                        arrival: start + pos.arrival,
                        bearing: pos.bearing,
                    },
                    geometry: { type: "Point", coordinates: pos.coordinates },
                });
            }
            source.setData({ type: "FeatureCollection", features });
        }, 100);
        return () => clearInterval(timer);
    }, [source, trips, tracks]);

    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms ${station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ")}`;
    if (!station.coordinates) {
        return (
            <Paper role="region" aria-label={label} sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320 }}>
                <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
            </Paper>
        );
    }

    return <MapView containerRef={container} ariaLabel={label} sx={{ minHeight: 320 }} />;
}
