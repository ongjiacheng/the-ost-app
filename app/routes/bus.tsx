import { useNavigate, useSearchParams } from "react-router";

import Container from "@mui/material/Container";
import { useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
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
import { fetchJson } from "../server/storage";

import type { FeatureCollection, Point } from "geojson";
import type { Route } from "./+types/bus";

export function meta() {
    return [{ title: "Bus Services | One Stop Transport" }];
}

export async function loader() {
    return {
        stops: (await fetchJson<FeatureCollection<Point, { code: string; name: string }>>("bus.geojson", {
            error: "Failed to fetch bus stop map",
        }))!,
    };
}

const views = [
    { value: "type", label: "Type / Number" },
    { value: "package", label: "Package / Operator" },
];

export default function Buses({ loaderData: { stops } }: Route.ComponentProps) {
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get("view") === "package" ? "package" : "type";
    const operator = searchParams.get("operator");

    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus" }]}
                title="Bus"
                icon={<DirectionsBusIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
                action={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
                        <Typography>By</Typography>
                        <Toggle
                            ariaLabel="Group bus services by"
                            value={view}
                            options={views}
                            onChange={next => setSearchParams({ view: next })}
                        />
                    </Stack>
                }
            />
            <BusMap stops={stops} />
            {view === "package" &&
                busPackage.filter(pack => !operator || pack.operator === operator).map(pack => (
                    <Stack component="section" key={pack.name} id={`package-${pack.name}`} sx={{ mt: 3 }}>
                        <Typography component="h2" variant="h5" sx={{ mb: 0 }}>{pack.name} Bus Package</Typography>
                        <Typography color="text.secondary" sx={{ mb: 1 }}>Operated by {pack.operator} from {pack.depot} Bus Depot</Typography>
                        <BusTable table={pack.services} />
                    </Stack>
                ))
            }
            {view === "type" &&
                busType.map(type => (
                    <Stack component="section" key={type.name} id={`type-${type.name}`} sx={{ mt: 3 }}>
                        <Typography component="h2" variant="h5" sx={{ mb: 1 }}>{type.name}</Typography>
                        <BusTable table={type.services} />
                    </Stack>
                ))
            }
        </Container>
    );
}

function BusMap({ stops }: { stops: FeatureCollection<Point, { code: string; name: string }> }) {
    const navigate = useNavigate();
    const { palette } = useTheme();

    const { container } = useMapLibre({
        dep: stops,
        onLoad: (map, colorMode) => {
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
            const content = document.createElement("div");
            content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";

            map.addSource("stops", { type: "geojson", data: stops, generateId: true });
            map.addLayer({
                id: "stops",
                type: "circle",
                source: "stops",
                paint: {
                    "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], "#A1D242"],
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 4, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 9, 5],
                    ],
                },
            });
            map.addLayer({
                id: "stops-hit-area",
                type: "circle",
                source: "stops",
                paint: {
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 6, 16, 12],
                    "circle-opacity": 0,
                },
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
                const badge = document.createElement("strong");
                badge.style.cssText = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222";
                badge.textContent = stop.properties.code;
                content.replaceChildren(badge, stop.properties.name);
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "stops-hit-area", clear);
            map.on("click", "stops-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const code = event.features?.[0]?.properties?.code;
                if (typeof code === "string") navigate(`/stop/${encodeURIComponent(code)}`);
            });
            map.on("click", event => {
                if (!map.queryRenderedFeatures(event.point, { layers: ["stops-hit-area"] }).length) clear();
            });

            return () => popup.remove();
        },
    });

    return <MapView containerRef={container} />;
}
