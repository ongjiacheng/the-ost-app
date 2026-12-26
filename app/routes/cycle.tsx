import "maplibre-gl/dist/maplibre-gl.css";

import { useEffect, useRef } from "react";
import { Link as RouterLink, useLoaderData, useNavigate } from "react-router";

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
import TableContainer from "@mui/material/TableContainer";
import TableRow from "@mui/material/TableRow";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";

import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import { lineMap, storageUrl } from "../constants";

import type { FeatureCollection } from "geojson";
import type { VideoType } from "../types";
import type { Route } from "./+types/cycle";

maplibre.setWorkerUrl(workerUrl);

export function meta() {
    return [{ title: "Cycle | One Stop Transport" }];
}

export async function loader() {
    const bikethrough = await fetch(`${storageUrl}/bikethrough.json`)
        .then(response => {
            if (!response.ok) throw new Response("Failed to fetch park connector videos", { status: response.status });
            return response.json();
        })
        .catch(error => {
            console.error("Failed to fetch park connector videos", error);
            throw error;
        }) as VideoType[];
    const cyclingTours = await fetch(`${storageUrl}/cycling_tours.json`)
        .then(response => response.json())
        .catch(error => {
            console.error("Failed to fetch cycling tours", error);
            throw error;
        }) as VideoType[];
    const network = await fetch(`${storageUrl}/bikethrough.geojson`).then(response => {
        if (!response.ok) throw new Response("Failed to fetch park connector map", { status: response.status });
        return response.json() as Promise<FeatureCollection>;
    });
    return { bikethrough, cyclingTours, network };
}

export default function Cycle({
    loaderData: { bikethrough, cyclingTours }
}: Route.ComponentProps) {
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">Cycle</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", sm: "left" }, py: 2 }}>
                <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", sm: "flex-start" }, gap: 1 }}>
                    Cycle<DirectionsBikeIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore park connectors and cycling towns.</Typography>
            </Box>
            <ParkConnectors videos={bikethrough} />
            <CyclingTowns videos={cyclingTours} />
        </Container>
    )
}

function CycleMap() {
    const { network } = useLoaderData<typeof loader>();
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
            map.addSource("network", { type: "geojson", data: network });
            for (const [id, width] of [["network-lines", 4], ["network-hover", 5], ["network-hit-area", 10]] as const) {
                const layer: maplibre.LineLayerSpecification = {
                    id, type: "line", source: "network",
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                        "line-color": palette.primary.main,
                        "line-width": width,
                        "line-offset": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 0, 12, -1, 18, -8],
                        "line-opacity": id === "network-hit-area" ? 0 : 1
                    }
                };
                if (id === "network-hover") layer.filter = ["==", ["get", "id"], ""];
                map.addLayer(layer);
            }
            map.addImage("network-arrow", {
                width: 7, height: 7,
                data: new Uint8Array([...["...#...", "....#..", ".....#.", "#######", ".....#.", "....#..", "...#..."].join("")].flatMap(pixel => [255, 255, 255, pixel === "#" ? 255 : 0]))
            });
            map.addLayer({
                id: "network-arrows", type: "symbol", source: "network",
                layout: {
                    "symbol-placement": "line",
                    "symbol-spacing": 160,
                    "icon-image": "network-arrow",
                    "icon-offset": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, ["literal", [0, 0]], 12, ["literal", [0, -1]], 18, ["literal", [0, -8]]],
                    "icon-keep-upright": false,
                    "icon-ignore-placement": true
                },
                paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0, 22, 1] }
            });

            const mousemove = (event: maplibre.MapLayerMouseEvent) => {
                const properties = event.features?.[0]?.properties;
                if (typeof properties?.id !== "string") return;
                map.setFilter("network-hover", ["==", ["get", "id"], properties.id]);
                content.textContent = `${properties.title} (${properties.bound})`;
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            };
            const mouseleave = () => {
                map.setFilter("network-hover", ["==", ["get", "id"], ""]);
                popup.remove();
                map.getCanvas().style.cursor = "";
            };
            const click = (event: maplibre.MapLayerMouseEvent) => {
                const properties = event.features?.[0]?.properties;
                if (typeof properties?.id !== "string") return;
                navigate(`/pc/${encodeURIComponent(properties.id)}`, {
                    state: {
                        position: [event.lngLat.lng, event.lngLat.lat],
                        bound: properties.bound,
                        autoplay: true
                    }
                });
            };
            map.on("mousemove", "network-hit-area", mousemove);
            map.on("mouseleave", "network-hit-area", mouseleave);
            map.on("click", "network-hit-area", click);
        });
        return () => {
            popup.remove();
            map.remove();
        };
    }, [colorMode, palette.primary.main, navigate, network]);

    return (
        <Paper
            ref={container}
            role="region"
            aria-label="Park connector network map"
            sx={{
                minWidth: 0, width: "100%", aspectRatio: "16 / 9"
            }}
        />
    );
}

function ParkConnectors({ videos }: { videos: VideoType[] }) {
    const pcns = videos.flatMap(video => {
        const names = video.title.split(" & ");
        const shared = names.length > 1 && names[names.length - 1].endsWith(" Park Connectors");

        return names
            .map(name => {
                name = (shared ? `${name.replace(/ Park Connectors$/, "")} Park Connector` : name).replace(/Park Connector/gi, "PC");
                return {
                    name,
                    slug: encodeURIComponent(name.toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "")),
                    video
                };
            });
    }).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));

    return (
        <Stack component="section" sx={{ textAlign: "left" }}>
            <CycleMap />
            <Typography component="h2" variant="h5" sx={{ mt: 3, mb: 1, textAlign: "center" }}>Park Connectors</Typography>
            <TableContainer component={Paper} tabIndex={0} role="region" aria-label="Park connectors" sx={{ maxHeight: "80vh", overflowY: "auto", scrollBehavior: "smooth", bgcolor: "action.hover" }}>
                <Table aria-label="PCs">
                    <TableBody>
                        {pcns.map(({ name, slug, video }) => (
                            <TableRow key={`${video.videoId}-${name}`} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link component={RouterLink} to={`/pc/${slug}`} underline="none" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}>
                                        {name}
                                        <ArrowForwardIcon fontSize="small" aria-hidden="true" />
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Stack>
    )
}

function CyclingTowns({ videos }: { videos: VideoType[] }) {
    return (
        <Stack component="section" sx={{ mt: 3, textAlign: "left" }}>
            <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>Cycling Towns</Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label="Cycling towns">
                    <TableBody>
                        {videos.map(video => (
                            <TableRow key={video.videoId} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}
                                        underline="none" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}>
                                        <Typography component="span" variant="inherit">
                                            {video.title.split(/\b([A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g).map((text, index) => index % 2 && lineMap[text.slice(0, 2)] ? (
                                                <Chip key={index} component="span" size="small" label={text} sx={{
                                                    width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                    fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                    position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                                    bgcolor: lineMap[text.slice(0, 2)]?.light,
                                                    color: ["CC", "CR", "CP"].includes(text.slice(0, 2)) ? "#222" : "#FFF"
                                                }} />
                                            ) : text)}
                                        </Typography>
                                        <ArrowOutwardIcon fontSize="small" aria-hidden="true" />
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>
        </Stack>
    )
}
