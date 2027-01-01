import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Position } from "geojson";
import { busLoadMap } from "../../lib/bus/catalog";
import { busPredictions } from "../../lib/bus/timings";
import { nodeHref, serviceHref, type Flow } from "../../lib/transport";
import MapView from "../../maps/MapView";
import { addBusLayers, addNodeLayers } from "../../maps/layers";
import { renderBusPopup, renderNodePopup } from "../../maps/popups";
import { useNodeMap } from "../../maps/useMapLibre";
import { useMapPopup } from "../../maps/useMapPopup";
import { useNodeVolumeMap } from "../../maps/useNodeVolumeMap";
import VolumeOverlay from "../volume/VolumeOverlay";
import type { BusArrival } from "../../lib/bus/types";
import type { VolumeMap } from "../../lib/volume/types";

const hide = ["buses", "stops", "stations"], dim = { id: "after", base: 1 };

type Props = {
    stop: { code: string; name: string; coordinates?: Position };
    network: FeatureCollection;
    services: BusArrival["Services"] | undefined;
    volume?: VolumeMap | null;
    focus?: string | null;
    onFlow?: (flow: Flow) => void;
    onClose?: () => void;
};

export default function StopMap({ stop, network, services, volume, focus, onFlow, onClose }: Props) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map, mode, source } = useNodeMap(stop.code, stop.coordinates, network, map => {
        map.addLayer({
            id: "before", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], true], layout: { "line-cap": "round" },
            paint: { "line-color": "#A1D242", "line-width": 4, "line-opacity": 0.1, "line-dasharray": [0, 2] },
        });
        map.addLayer({
            id: "after", type: "line", source: "network", filter: ["==", ["get", "beforeStop"], false],
            paint: { "line-color": "#A1D242", "line-width": 4 },
        });
        addBusLayers(map, palette, "service");
        addNodeLayers(map, network, palette.primary.main, "buses");
        return "buses";
    });

    useMapPopup(map, Boolean(source) && !volume, {
        layers: ["buses", "stations", "stops", "before", "after"],
        render: (parts, { layer, properties: props }) => {
            if (layer.id === "buses") renderBusPopup(parts, props);
            else if (props.station) renderNodePopup(parts, "station", props.station, props.name);
            else if (props.stop) renderNodePopup(parts, "stop", props.stop, props.name);
            else parts.content.textContent = props.service ?? props.name;
            return !props.stop;
        },
        click: ({ properties: props }) => {
            if (props.station) navigate(nodeHref("station", props.name));
            else if (props.service) navigate(serviceHref({ mode: "bus", code: props.service }));
        },
    });
    useNodeVolumeMap({ map, ready: Boolean(source), mode, kind: "stop", center: stop.coordinates, volume, focus, hide, dim, maxZoom: 15 });

    useEffect(() => {
        if (!source || volume) return;
        const features: FeatureCollection["features"] = [];
        for (const service of services ?? []) {
            for (const bus of busPredictions(service)) {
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

    return (
        <MapView containerRef={container} unavailable={!stop.coordinates}>
            {volume && onFlow && onClose && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClose} />}
        </MapView>
    );
}
