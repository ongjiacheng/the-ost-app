import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import MapView from "../MapView";
import VolumeOverlay from "../volume/VolumeOverlay";
import { useMapLibre } from "../../hooks/useMapLibre";
import { useNodeVolumeMap } from "../../hooks/useNodeVolumeMap";
import { addCapletShape, addTrainShape, buildTrainFeatures, createCaplet, popupStyle } from "../../lib/map";
import { formatClock } from "../../lib/time";
import { lightTrainLines, trainThemeMap } from "../../lib/train";

import type { FeatureCollection, Position } from "geojson";
import type { VolumeMapDataType } from "../../lib/volume";
import type { TrainPatternType } from "../../types";

const hide = ["exits", "stops", "stations", "platforms", "trains"], dim = { id: "network", base: 0.82 };

export type StationMapProps = {
    station: {
        name: string;
        codes: string[];
        coordinates?: Position;
        platformGroups: { coordinates: Position; labels: { lineCode: string; label: string }[] }[];
    };
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: TrainPatternType[];
    volume?: VolumeMapDataType | null;
    focus?: string | null;
    onFlow?: (flow: "from" | "to") => void;
    onClose?: () => void;
};

export default function StationMap({ station, network, tracks, trips, volume, focus, onFlow, onClose }: StationMapProps) {
    const [source, setSource] = useState<maplibre.GeoJSONSource>(), navigate = useNavigate(), { palette } = useTheme();
    const active = useRef(Boolean(volume));
    useEffect(() => { active.current = Boolean(volume); }, [volume]);
    const { container, map, mode } = useMapLibre({
        center: station.coordinates as [number, number] | undefined, zoom: 17, disabled: !station.coordinates, dep: station.name,
        onLoad: (map, mode) => {
            const colors = Object.fromEntries(Object.entries(trainThemeMap).map(([code, value]) => [code, value[mode]]));
            const content = document.createElement("div"), identifier = document.createElement("strong"), detail = document.createElement("em");
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false }).setDOMContent(content);
            detail.style.display = "block";
            let pointer: maplibre.MapMouseEvent | undefined, timer: ReturnType<typeof setInterval>, disposed = false;
            document.fonts.load("700 40px Inter", "NS12345").catch(() => {}).then(() => {
                if (disposed) return;
                map.addSource("network", {
                    type: "geojson", data: { type: "FeatureCollection", features: network.features.filter(f => f.geometry.type === "LineString") },
                });
                map.addLayer({
                    id: "network", type: "line", source: "network",
                    paint: {
                        "line-color": ["to-color", ["get", ["get", "lineCode"], ["literal", colors]], palette.primary.main],
                        "line-width": 4, "line-opacity": 0.82,
                    },
                });
                const ctx = new OffscreenCanvas(36, 36).getContext("2d")!;
                ctx.fillStyle = "#F8D45E";
                ctx.beginPath();
                ctx.roundRect(0, 0, 36, 36, 8);
                ctx.fill();
                map.addImage("exit", ctx.getImageData(0, 0, 36, 36), { pixelRatio: 2 });
                map.addSource("exits", {
                    type: "geojson", data: { type: "FeatureCollection", features: network.features.filter(f => f.properties?.exit != null) },
                });
                map.addLayer({
                    id: "exits", type: "symbol", source: "exits", paint: { "text-color": "#222" },
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                        "icon-image": "exit", "text-field": ["get", "exit"], "text-size": 10,
                    },
                });
                for (const key of ["stop", "station"] as const) {
                    const id = `${key}s`, features = network.features.filter(f => f.properties?.[key] != null);
                    addCapletShape(map, features, key, palette.primary.main);
                    map.addSource(id, { type: "geojson", data: { type: "FeatureCollection", features } });
                    map.addLayer({
                        id, type: "symbol", source: id,
                        layout: {
                            "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": `${key}-{${key}}`,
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
                            labels.forEach(({ lineCode: prefix, label }, i) => {
                                const x = i * 40 + 18;
                                badge.beginPath();
                                badge.arc(x, 18, 18, 0, 2 * Math.PI);
                                badge.fillStyle = trainThemeMap[prefix]?.light ?? palette.primary.main;
                                badge.fill();
                                badge.fillStyle = lightTrainLines.has(prefix) ? "#222" : "#FFF";
                                badge.fillText(label, x, 18, 30);
                            });
                            map.addImage(`platform-${index}`, badge.getImageData(0, 0, badge.canvas.width, 36), { pixelRatio: 2 });
                            return {
                                type: "Feature" as const, geometry: { type: "Point" as const, coordinates },
                                properties: { index, station: true, stationCodes: station.codes.join(" "), name: station.name },
                            };
                        }),
                    },
                });
                map.addLayer({
                    id: "platforms", type: "symbol", source: "platforms",
                    layout: { "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "platform-{index}" },
                });
                map.addSource("trains", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
                addTrainShape(map, mode);
                map.addLayer({
                    id: "trains", type: "symbol", source: "trains",
                    layout: {
                        "icon-allow-overlap": true, "icon-ignore-placement": true, "icon-image": "train-{lineCode}",
                        "icon-rotate": ["get", "bearing"], "icon-rotation-alignment": "map", "icon-pitch-alignment": "viewport",
                    },
                });
                setSource(map.getSource<maplibre.GeoJSONSource>("trains")!);
                const hover = (event: maplibre.MapMouseEvent) => {
                    if (active.current) { popup.remove(); return; }
                    const feature = event.type === "mouseout"
                        ? undefined : map.queryRenderedFeatures(event.point, { layers: ["trains", "platforms", "stops", "stations"] })[0];
                    const data = feature?.properties;
                    map.getCanvas().style.cursor = data?.stop || data?.slug ? "pointer" : "";
                    if (feature?.layer.id === "trains") {
                        const { run, name, departure, arrival } = feature.properties, now = Date.now() / 1000, departing = now < departure;
                        const seconds = Math.max(0, Math.ceil((departing ? departure : arrival) - now));
                        content.style.cssText = popupStyle;
                        identifier.textContent = String(run);
                        detail.textContent = `${departing ? "Departs" : "Arrives"} ${formatClock(seconds)}`;
                        const match = /^([A-Z]{2}(?:\d+|[A-Z]))\s+(.+)$/.exec(name);
                        content.replaceChildren(identifier, "\nto ", ...(match ? [...createCaplet("station", match[1]), match[2]] : [name]), detail);
                        popup.setOffset(8);
                    } else if (data?.stop || data?.station) {
                        content.style.cssText = "color:#222";
                        content.replaceChildren(...createCaplet(data.stop ? "stop" : "station", data.stop ?? data.stationCodes), data.name);
                        popup.setOffset(10);
                    } else return popup.remove();
                    popup.setLngLat(event.lngLat).addTo(map);
                };
                map.on("mousemove", event => hover(pointer = event));
                map.on("mouseout", event => { pointer = undefined; hover(event); });
                timer = setInterval(() => { if (pointer && popup.isOpen() && !active.current) hover(pointer); }, 1000);
                map.on("click", ["trains", "platforms", "stops", "stations"], event => {
                    if (active.current) return;
                    const data = event.features?.[0]?.properties;
                    if (data?.stop) navigate(`/stop/${data.stop}`);
                    else if (data?.slug) navigate(`/station/${data.slug}`);
                });
            });
            return () => { disposed = true; clearInterval(timer); setSource(undefined); popup.remove(); };
        },
    });

    useNodeVolumeMap({ map, ready: Boolean(source), mode, kind: "station", center: station.coordinates, volume, focus, hide, dim, maxZoom: 14 });

    useEffect(() => {
        if (!source || !trips.length || volume) return;
        const runs = trips
            .flatMap(({ runs, stops, lineCode, name }) => runs.map(([start, run]) => ({ start, run, name, stops, lineCode })))
            .sort((a, b) => a.start - b.start);
        const timer = setInterval(() => {
            source.setData({ type: "FeatureCollection", features: buildTrainFeatures(runs, tracks, Date.now() / 1000) });
        }, 100);
        return () => clearInterval(timer);
    }, [source, trips, tracks, volume]);

    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms ` +
        station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    if (!station.coordinates) {
        return (
            <Paper role="region" aria-label={label} sx={{ width: "100%", aspectRatio: "16 / 9", minHeight: 320 }}>
                <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
            </Paper>
        );
    }
    return (
        <MapView containerRef={container} ariaLabel={label}>
            {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
        </MapView>
    );
}
