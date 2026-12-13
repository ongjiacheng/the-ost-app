import Container from '@mui/material/Container';
import SubwayIcon from '@mui/icons-material/Subway';
import Box from '@mui/material/Box';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link'
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { Link as RouterLink, useNavigate } from "react-router";

import { useEffect, useRef } from "react";
import { useColorScheme, useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import type { FeatureCollection } from "geojson";

import stations from "../assets/stations.json";
import type { TrainStationType } from "../types";
import { lineMap } from "../types";
import type { Route } from "./+types/mrt";

maplibre.setWorkerUrl(workerUrl);

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export async function loader() {
    const lines = {
        CCL: "CC", DTL: "DT", EWL: "EW", NEL: "NE", NSL: "NS", TEL: "TE",
        BPLRT: "BP", PGLRT: "PT", SKLRT: "ST"
    };
    const stationList = stations.flatMap(line => line.stations);
    const networks = await Promise.all(Object.entries(lines).map(async ([line, code]) => {
        const response = await fetch(`https://storage.googleapis.com/the-ost-app/map/${line}.geojson`);
        if (!response.ok) throw new Response(`Failed to fetch ${line} map`, { status: response.status });
        const network = await response.json() as FeatureCollection;
        return network.features.map((feature, index) => {
            const name = feature.properties?.["name:en"] ?? feature.properties?.name;
            const matches = feature.geometry.type === "Point" && typeof name === "string"
                ? stationList.filter(station => station.english.toLowerCase() === name.toLowerCase()) : [];
            return {
                ...feature,
                properties: {
                    ...feature.properties,
                    lineCode: code,
                    routeId: `${line}-${feature.properties?.relation ?? index}`,
                    stationCodes: matches.map(station => station.code).join(" "),
                    stationName: matches[0]?.english
                }
            };
        });
    }));
    const network: FeatureCollection = { type: "FeatureCollection", features: networks.flat() };
    return { network };
}

export default function MRT({ loaderData: { network } }: Route.ComponentProps) {
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">MRT</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", sm: "left" }, py: 2 }}>
                <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", sm: "flex-start" }, gap: 1 }}>
                    MRT<SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore MRT stations by line.</Typography>
            </Box>
            <MRTMap network={network} />
            {stations.filter(line => line.line.endsWith(" MRT Line")).map(line => (
                <Box component="section" key={line.line} sx={{ mt: 1, mb: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{line.line}</Typography>
                    <MRTTable line={line.stations} />
                </Box>
            ))
            }
        </Container>
    )
}

function MRTMap({ network }: { network: FeatureCollection }) {
    const container = useRef<HTMLDivElement>(null);
    const navigate = useNavigate();
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;

    useEffect(() => {
        if (!colorMode) return;
        const colors = Object.fromEntries(Object.entries(lineMap).map(([code, color]) => [code, color[colorMode]]));
        const lineColor: maplibre.ExpressionSpecification = ["to-color", ["get", ["get", "lineCode"], ["literal", colors]]];
        const map = new maplibre.Map({
            container: container.current!,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`,
            bounds: [[103.600, 1.235], [104.045, 1.475]],
            fitBoundsOptions: { padding: 20 },
            attributionControl: false
        });
        map.addControl(new maplibre.AttributionControl({ compact: true }));
        map.addControl(new maplibre.ScaleControl(), "top-right");
        map.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        map.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        map.addControl(new maplibre.FullscreenControl({ container: container.current! }), "top-right");
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div");
        content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";
        map.once("load", () => {
            map.addSource("network", { type: "geojson", data: network, generateId: true });
            for (const [id, width] of [["network-lines", 4], ["network-hover", 5], ["network-hit-area", 10]] as const) {
                const layer: maplibre.LineLayerSpecification = {
                    id, type: "line", source: "network",
                    filter: ["==", ["geometry-type"], "LineString"],
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                        "line-color": lineColor,
                        "line-width": width,
                        "line-opacity": id === "network-hit-area" ? 0 : 1
                    }
                };
                if (id === "network-hover") layer.filter = ["==", ["get", "routeId"], ""];
                map.addLayer(layer);
            };

            map.addLayer({
                id: "stations", type: "circle", source: "network",
                filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], lineColor],
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 4, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 9, 5]
                    ]
                }
            });
            map.addLayer({
                id: "stations-hit-area", type: "circle", source: "network",
                filter: ["==", ["geometry-type"], "Point"],
                paint: {
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 6, 16, 12],
                    "circle-opacity": 0
                }
            });
            let hoveredStation: string | number | undefined;
            map.on("mousemove", "stations-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const station = event.features?.[0];
                if (!station?.properties || station.id === undefined || hoveredStation === station.id) return;
                if (hoveredStation !== undefined) map.setFeatureState({ source: "network", id: hoveredStation }, { hover: false });
                hoveredStation = station.id;
                map.setFeatureState({ source: "network", id: hoveredStation }, { hover: true });
                map.setFilter("network-hover", ["==", ["get", "routeId"], ""]);
                content.textContent = `${station.properties.stationCodes ?? ""} ${station.properties["name:en"] ?? station.properties.name ?? ""}`.trim();
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "stations-hit-area", () => {
                if (hoveredStation !== undefined) map.setFeatureState({ source: "network", id: hoveredStation }, { hover: false });
                hoveredStation = undefined;
                popup.remove();
                map.getCanvas().style.cursor = "";
            });
            map.on("click", "stations-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const name = event.features?.[0]?.properties?.stationName;
                if (typeof name === "string") navigate(`/station/${encodeURIComponent(name.toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, ""))}`);
            });

            map.on("mousemove", "network-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                if (map.queryRenderedFeatures(event.point, { layers: ["stations-hit-area"] }).length) return;
                const properties = event.features?.[0]?.properties;
                if (typeof properties?.routeId !== "string") return;
                map.setFilter("network-hover", ["==", ["get", "routeId"], properties.routeId]);
                content.textContent = properties["name:en"] ?? properties.name ?? properties.ref;
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "network-hit-area", () => {
                if (hoveredStation !== undefined) return;
                map.setFilter("network-hover", ["==", ["get", "routeId"], ""]);
                popup.remove();
                map.getCanvas().style.cursor = "";
            });
        });
        return () => {
            popup.remove();
            map.remove();
        };
    }, [colorMode, network, palette.common, navigate]);

    return (
        <Paper
            ref={container}
            role="region"
            aria-label="MRT and LRT network map"
            sx={{
                minWidth: 0, width: "100%", aspectRatio: "16 / 9", mb: 3
            }}
        />
    );
}

function MRTTable(props: { line: TrainStationType[] }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table aria-label="MRT stations" sx={{ py: 1, borderColor: "divider", tableLayout: "fixed", minWidth: 650 }}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={{ width: "15%" }}>Code</TableCell>
                        <TableCell sx={{ width: "35%" }}>English (Malay) Name</TableCell>
                        <TableCell sx={{ width: "20%" }}>Chinese</TableCell>
                        <TableCell sx={{ width: "30%" }}>Tamil</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {props.line.map(station => (
                        <TableRow key={station.english}>
                            <TableCell>
                                <Typography variant="body2" sx={{ color: `light-dark(${lineMap[station.code.slice(0, 2)]?.light ?? "#999999"}, ${lineMap[station.code.slice(0, 2)]?.dark ?? "#999999"})` }}>
                                    {station.code}
                                </Typography>
                            </TableCell>
                            <TableCell>
                                <Link component={RouterLink} to={`/station/${encodeURIComponent(station.english.toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, ""))}`} underline="hover">
                                    {station.english} {station.malay && `\n(${station.malay})`}
                                </Link>
                            </TableCell>
                            <TableCell>{station.chinese}</TableCell>
                            <TableCell>{station.tamil}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Paper>
    )
}
