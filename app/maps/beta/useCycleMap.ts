import { usePageNavigate as useNavigate } from "../../hooks/beta/usePageNavigate";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection } from "geojson";
import { pcHref } from "../../lib/pc/catalog";
import { addPCNetwork } from "../pc";
import { useMapLibre } from "../useMapLibre";
import { useMapPopup } from "../useMapPopup";
import type { PCState } from "../../lib/pc/types";

export type CycleMapOptions = { network: FeatureCollection };

export function useCycleMap({ network }: CycleMapOptions) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map } = useMapLibre({ dep: network, onLoad: map => addPCNetwork(map, network, palette.primary.main) });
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
    return { container };
}
