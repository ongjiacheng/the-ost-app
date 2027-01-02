import { useMemo } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Position } from "geojson";
import { lightTrainLines, trainThemeMap } from "../../lib/train/catalog";
import { nodeHref, type Flow } from "../../lib/transport";
import MapView from "../../maps/MapView";
import { addNodeLayers, addTrainLayers } from "../../maps/layers";
import { renderNodePopup, renderTrainPopup } from "../../maps/popups";
import { useNodeMap } from "../../maps/useMapLibre";
import { useMapPopup } from "../../maps/useMapPopup";
import { useNodeVolumeMap } from "../../maps/useNodeVolumeMap";
import { useTrainAnimation } from "../../maps/useTrainAnimation";
import VolumeOverlay from "../volume/VolumeOverlay";
import type { TrainPattern } from "../../lib/train/types";
import type { VolumeMap } from "../../lib/volume/types";

const hide = ["exits", "stops", "stations", "platforms", "trains"], dim = { id: "network", base: 0.82 };

type Props = {
    station: {
        name: string;
        codes: string[];
        coordinates?: Position;
        platformGroups: { coordinates: Position; labels: { lineCode: string; label: string }[] }[];
    };
    network: FeatureCollection;
    tracks: Record<string, Position[]>;
    trips: TrainPattern[];
    volume?: VolumeMap | null;
    focus?: string | null;
    onFlow?: (flow: Flow) => void;
    onClose?: () => void;
};

export default function StationMap({ station, network, tracks, trips, volume, focus, onFlow, onClose }: Props) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map, mode, source } = useNodeMap(station.name, station.coordinates, network, (map, mode) => {
        const colors = Object.fromEntries(Object.entries(trainThemeMap).map(([code, value]) => [code, value[mode]]));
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
            id: "exits", type: "symbol", source: "exits", paint: { "text-color": palette.common.black },
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true, "text-allow-overlap": true, "text-ignore-placement": true,
                "icon-image": "exit", "text-field": ["get", "exit"], "text-size": 10,
            },
        });
        addNodeLayers(map, network, palette.primary.main);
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
                        badge.fillStyle = lightTrainLines.has(prefix) ? palette.common.black : palette.common.white;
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
        addTrainLayers(map, mode);
        return "trains";
    });

    useMapPopup(map, Boolean(source) && !volume, {
        layers: ["trains", "platforms", "stops", "stations"],
        render: (parts, { layer, properties: props }) => {
            if (layer.id === "trains") renderTrainPopup(parts, props);
            else renderNodePopup(parts, props.stop ? "stop" : "station", props.stop ?? props.stationCodes, props.name);
            return Boolean(props.stop || props.slug);
        },
        click: ({ properties: props }) => {
            if (props.stop) navigate(nodeHref("stop", props.stop));
            else if (props.slug) navigate(nodeHref("station", props.slug));
        },
    });
    useNodeVolumeMap({ map, ready: Boolean(source), mode, kind: "station", center: station.coordinates, volume, focus, hide, dim, maxZoom: 14 });

    const runs = useMemo(() => trips
        .flatMap(({ runs, stops, lineCode, name }) => runs.map(([start, run]) => ({ start, run, name, stops, lineCode })))
        .sort((a, b) => a.start - b.start), [trips]);
    useTrainAnimation(map, Boolean(source) && !volume, runs, tracks);

    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms ` +
        station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    return (
        <MapView containerRef={container} ariaLabel={label} unavailable={!station.coordinates}>
            {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
        </MapView>
    );
}
