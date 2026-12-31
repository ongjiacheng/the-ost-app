import { useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router";

import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import Typography from "@mui/material/Typography";
import DirectionsBusIcon from "@mui/icons-material/DirectionsBus";
import * as maplibre from "maplibre-gl";

import busPackage from "../assets/bus_package.json";
import busType from "../assets/bus_type.json";
import BusTable from "../components/bus/BusTable";
import Header from "../components/Header";
import MapView from "../components/MapView";
import Toggle from "../components/Toggle";
import { useMapLibre } from "../hooks/useMapLibre";
import { loadCache, setCache } from "../lib/cache";
import { createCaplet, popupStyle } from "../lib/map";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, Point } from "geojson";
import type { Route } from "./+types/bus";

export function meta() { return [{ title: "Bus Services | One Stop Transport" }]; }

export async function loader() {
    return {
        stops: (await fetchJson<FeatureCollection<Point, { code: string; name: string }>>("bus.geojson", { error: "Failed to fetch bus stop map" }))!,
    };
}

export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) { return loadCache("bus", serverLoader); }

const views = [{ value: "type", label: "Type / Number" }, { value: "package", label: "Package / Operator" }];

export default function Buses({ loaderData }: Route.ComponentProps) {
    const { stops } = loaderData, [params, setParams] = useSearchParams();
    useEffect(() => { setCache("bus", loaderData); }, [loaderData]);
    const view = params.get("view") === "package" ? "package" : "type", operator = params.get("operator");
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus" }]} title="Bus"
                icon={<DirectionsBusIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
                action={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
                        <Typography>By</Typography>
                        <Toggle ariaLabel="Group bus services by" value={view} options={views} onChange={next => setParams({ view: next })} />
                    </Stack>
                }
            />
            <BusMap stops={stops} />
            {view === "package" && busPackage.filter(pack => !operator || pack.operator === operator).map(pack => (
                <Stack component="section" key={pack.name} id={`package-${pack.name}`} sx={{ mt: 3 }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 0 }}>{pack.name} Bus Package</Typography>
                    <Typography color="text.secondary" sx={{ mb: 1 }}>Operated by {pack.operator} from {pack.depot} Bus Depot</Typography>
                    <BusTable table={pack.services} />
                </Stack>
            ))}
            {view === "type" && busType.map(type => (
                <Stack component="section" key={type.name} id={`type-${type.name}`} sx={{ mt: 3 }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1 }}>{type.name}</Typography>
                    <BusTable table={type.services} />
                </Stack>
            ))}
        </Container>
    );
}

function BusMap({ stops }: { stops: FeatureCollection<Point, { code: string; name: string }> }) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container } = useMapLibre({
        dep: stops,
        onLoad: (map, mode) => {
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
            const content = document.createElement("div");
            content.style.cssText = popupStyle;
            map.addSource("stops", { type: "geojson", data: stops, generateId: true });
            map.addLayer({
                id: "stops", type: "circle", source: "stops",
                paint: {
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"], "#A1D242",
                    ],
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 4, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 9, 5],
                    ],
                },
            });
            map.addLayer({
                id: "stops-hit-area", type: "circle", source: "stops",
                paint: { "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 6, 16, 12], "circle-opacity": 0 },
            });
            let hovered: string | number | undefined;
            const clear = () => {
                if (hovered !== undefined) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
                hovered = undefined;
                popup.remove();
                map.getCanvas().style.cursor = "";
            };
            map.on("mousemove", "stops-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const stop = event.features?.[0];
                if (!stop?.properties || stop.id === undefined || hovered === stop.id) return;
                if (hovered !== undefined) map.setFeatureState({ source: "stops", id: hovered }, { hover: false });
                hovered = stop.id;
                map.setFeatureState({ source: "stops", id: hovered }, { hover: true });
                content.replaceChildren(...createCaplet("stop", stop.properties.code), stop.properties.name);
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "stops-hit-area", clear);
            map.on("click", "stops-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const code = event.features?.[0]?.properties?.code;
                if (typeof code === "string") navigate(`/stop/${encodeURIComponent(code)}`);
            });
            map.on("click", event => { if (!map.queryRenderedFeatures(event.point, { layers: ["stops-hit-area"] }).length) clear(); });
            return () => popup.remove();
        },
    });
    return <MapView containerRef={container} />;
}
