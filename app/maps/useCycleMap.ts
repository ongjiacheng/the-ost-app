import { useEffect } from "react";
import { useNavigate } from "react-router";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import type * as maplibre from "maplibre-gl";
import { pcHref, type PCState } from "../lib/pc";
import { addPCNetwork } from "./pc";
import { useMapLibre } from "./useMapLibre";
import { useMapPopup } from "./useMapPopup";

export function useCycleMap(network?: FeatureCollection, color?: string) {
    const navigate = useNavigate(), { palette } = useTheme(), ready = Boolean(network), stroke = color ?? palette.primary.main;
    const { container, map } = useMapLibre({
        dep: ready, disabled: !ready, onLoad: map => { if (network) addPCNetwork(map, network, stroke); },
    });
    useEffect(() => {
        if (!network || !map?.getStyle()?.sources?.network) return;
        map.getSource<maplibre.GeoJSONSource>("network")?.setData(network);
        for (const id of ["network-lines", "network-hover"]) map.setPaintProperty(id, "line-color", stroke);
    }, [map, network, stroke]);
    useMapPopup(map, true, {
        layers: ["network-hit-area"],
        hover: (map, hit) => {
            const id = hit?.properties.id ?? "", filter = map.getFilter("network-hover");
            if (!Array.isArray(filter) || filter[2] !== id) map.setFilter("network-hover", ["==", ["get", "id"], id]);
        },
        render: ({ content }, { properties }) => {
            content.textContent = `${properties.title} (${properties.bound})`;
            return typeof properties.id === "string";
        },
        click: ({ properties: { id, bound } }, point) => {
            if (typeof id === "string") navigate(pcHref(id), {
                state: { position: [point.lng, point.lat], bound, autoplay: true } satisfies PCState,
            });
        },
    });
    return container;
}
