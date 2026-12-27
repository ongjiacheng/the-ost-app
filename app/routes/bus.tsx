import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useRef } from "react";
import { Link as RouterLink, useNavigate, useSearchParams } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import { useColorScheme, useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";

import DirectionsBusIcon from "@mui/icons-material/DirectionsBus";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import busPackage from "../assets/bus_package.json";
import busType from "../assets/bus_type.json";

import { storageUrl } from "../constants";

import type { FeatureCollection, Point } from "geojson";
import type { Route } from "./+types/bus";

maplibre.setWorkerUrl(workerUrl);

export function meta() {
    return [{ title: "Bus Services | One Stop Transport" }];
}

export async function loader() {
    const response = await fetch(`${storageUrl}/bus.geojson`);
    if (!response.ok) throw new Response("Failed to fetch bus stop map", { status: response.status });
    const stops = await response.json() as FeatureCollection<Point, { code: string; name: string }>;
    return { stops };
}

export default function Buses({ loaderData: { stops } }: Route.ComponentProps) {
    const { palette } = useTheme();
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get("view") === "package" ? "package" : "type";
    const operator = searchParams.get("operator");
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">Bus</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" }, py: 2 }}>
                <Stack direction="row" sx={{ alignItems: "center", justifyContent: { xs: "center", sm: "space-between" }, flexWrap: "wrap", gap: 1 }}>
                    <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                        Bus<DirectionsBusIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
                        <Typography>By</Typography>
                        <ToggleButtonGroup aria-label="Group bus services by" value={view} size="small" exclusive
                            sx={{ border: 1, borderColor: "divider", borderRadius: 6, p: 0.5, flexWrap: "wrap", justifyContent: "center" }}
                            onChange={(_, view) => { if (view) setSearchParams({ view }); }}>
                            {["type", "package"].map(value => (
                                <ToggleButton key={value} value={value} style={{
                                    border: 0, borderRadius: 20,
                                    backgroundColor: value === view ? palette.primary.main : undefined
                                }}>{value === "type" ? "Type / Number" : "Package / Operator"}</ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    </Stack>
                </Stack>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore bus services by type or package.</Typography>
            </Box>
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
            {view === "type" && (
                busType.map(type => (
                    <Stack component="section" key={type.name} id={`type-${type.name}`} sx={{ mt: 3 }}>
                        <Typography component="h2" variant="h5" sx={{ mb: 1 }}>{type.name}</Typography>
                        <BusTable table={type.services} />
                    </Stack>
                ))
            )}
        </Container>
    )
}

function BusMap({ stops }: { stops: FeatureCollection<Point, { code: string; name: string }> }) {
    const container = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;

    useEffect(() => {
        if (!colorMode) return;
        const map = new maplibre.Map({
            container: container.current!,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`,
            bounds: [[103.600, 1.235], [104.045, 1.475]],
            fitBoundsOptions: { padding: 20 },
            attributionControl: { compact: true }
        });
        map.addControl(new maplibre.ScaleControl(), "top-right");
        map.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        map.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        map.addControl(new maplibre.FullscreenControl({ container: container.current! }), "top-right");
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div");
        content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";
        map.once("load", () => {
            map.getContainer().querySelector<HTMLElement>(".maplibregl-compact-show > .maplibregl-ctrl-attrib-button")?.click();
            map.addSource("stops", { type: "geojson", data: stops, generateId: true });
            map.addLayer({
                id: "stops", type: "circle", source: "stops",
                paint: {
                    "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], "#A1D242"],
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 4, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 9, 5]
                    ]
                }
            });
            map.addLayer({
                id: "stops-hit-area", type: "circle", source: "stops",
                paint: {
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 6, 16, 12],
                    "circle-opacity": 0
                }
            });
            let hoveredStop: string | number | undefined;
            map.on("mousemove", "stops-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const stop = event.features?.[0];
                if (!stop?.properties || stop.id === undefined || hoveredStop === stop.id) return;
                if (hoveredStop !== undefined) map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: false });
                hoveredStop = stop.id;
                map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: true });
                const stopCode = document.createElement("strong");
                stopCode.style.cssText = `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222`;
                stopCode.textContent = stop.properties.code;
                content.replaceChildren(stopCode, stop.properties.name);
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "stops-hit-area", () => {
                if (hoveredStop !== undefined) map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: false });
                hoveredStop = undefined;
                popup.remove();
                map.getCanvas().style.cursor = "";
            });
            map.on("click", "stops-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const code = event.features?.[0]?.properties?.code;
                if (typeof code === "string") navigate(`/stop/${encodeURIComponent(code)}`);
            });
            map.on("click", event => {
                if (!map.queryRenderedFeatures(event.point, { layers: ["stops-hit-area"] }).length) {
                    if (hoveredStop !== undefined) map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: false });
                    hoveredStop = undefined;
                    popup.remove();
                    map.getCanvas().style.cursor = "";
                }
            });
        });
        return () => {
            popup.remove();
            map.remove();
        };
    }, [colorMode, stops, palette.common, navigate]);

    return (
        <Paper
            ref={container}
            role="region"
            aria-label="Map"
            sx={{
                "& .maplibregl-user-location-dot::before": { content: "none" },
                minWidth: 0, width: "100%", aspectRatio: "16 / 9", "& .maplibregl-popup-content": { padding: "5px" }
            }}
        />
    );
}

function BusTable(props: { table: (string | null)[][] }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table>
                <TableBody>
                    {props.table.map((row, rowNo) => (
                        <TableRow key={rowNo}>
                            {row.map((col, colNo) => (
                                <TableCell align="center" key={colNo} sx={{ fontSize: { xs: "0.8rem", sm: "0.9rem", md: "1rem" } }}>
                                    {col
                                        ? (/\d/.test(col)
                                            ? <Link component={RouterLink} to={`${col}`} underline="hover">{col}</Link>
                                            : col)
                                        : ""}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Paper>
    )
}
