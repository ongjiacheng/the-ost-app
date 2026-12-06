import Container from "@mui/material/Container";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Link as RouterLink, useLoaderData, useNavigate } from "react-router";
import { useEffect, useRef } from "react";
import { useColorScheme, useTheme } from "@mui/material/styles";
import * as maplibre from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import type { Route } from "./+types/cycle";
import type { VideoType } from "../types";
import type { FeatureCollection } from "geojson";
import { parkConnectorMap } from "../types";

maplibre.setWorkerUrl(workerUrl);

export function meta() {
    return [{ title: "Cycle | One Stop Transport" }];
}

export async function loader() {
    const bikethrough = await fetch("https://storage.googleapis.com/the-ost-app/bikethrough.json")
        .then(response => {
            if (!response.ok) throw new Response("Failed to fetch park connector videos", { status: response.status });
            return response.json();
        })
        .catch(error => {
            console.error("Failed to fetch park connector videos", error);
            throw error;
        }) as VideoType[];
    const cyclingTours = await fetch("https://storage.googleapis.com/the-ost-app/cycling_tours.json")
        .then(response => response.json())
        .catch(error => {
            console.error("Failed to fetch cycling tours", error);
            throw error;
        }) as VideoType[];
    const network = await fetch("https://storage.googleapis.com/the-ost-app/bikethrough.geojson").then(response => {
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
            bounds: [[103.6, 1.22], [104.03, 1.48]],
            fitBoundsOptions: { padding: 20 },
            attributionControl: false
        });
        map.addControl(new maplibre.AttributionControl({ compact: true }));
        map.addControl(new maplibre.ScaleControl(), "top-right");
        map.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        map.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        map.addControl(new maplibre.FullscreenControl({ container: container.current! }), "top-right");
        const colors = Object.fromEntries(Object.entries(parkConnectorMap).map(([name, colors]) => [name, colors[colorMode === "dark" ? "dark" : "light"]]));
        const loops = Object.entries(colors).filter(([name]) => name.endsWith(" Loop"));
        const legend = document.createElement("details");
        map.addControl({
            onAdd() {
                legend.className = "maplibregl-ctrl maplibregl-ctrl-group loop-legend";
                legend.setAttribute("aria-label", "Park connector loops legend");
                legend.open = map.getContainer().clientWidth >= 600;
                legend.innerHTML = "<summary>Park Connectors</summary><ul>" + loops
                    .map(([name, color]) => `<li><span aria-hidden="true" style="background:${color}"></span>${name}</li>`)
                    .join("") + "</ul>";
                legend.onwheel = event => event.stopPropagation();
                return legend;
            },
            onRemove() { legend.remove(); }
        }, "top-left");
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        const content = document.createElement("div");
        content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";
        map.once("load", () => {
            const color: maplibre.ExpressionSpecification = [
                "match", ["get", "id"],
                ["singapore-river-promenade", "gardens-by-the-bay"], colors["Southern Ridges Loop"],
                "marina-promenade", colors["Central Urban Loop"],
                loops.reduceRight<maplibre.ExpressionSpecification>(
                    (fallback, [name, color]) => [
                        "case", ["in", name, ["coalesce", ["get", "routes"], ["literal", []]]], color, fallback
                    ],
                    ["literal", palette.primary.main]
                )
            ];
            map.addSource("network", { type: "geojson", data: network });
            for (const [id, width] of [["network-lines", 4], ["network-hover", 5], ["network-hit-area", 10]] as const) {
                const layer: maplibre.LineLayerSpecification = {
                    id, type: "line", source: "network",
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: { "line-color": color, "line-width": width, "line-opacity": id === "network-hit-area" ? 0 : 1 }
                };
                if (id === "network-hover") layer.filter = ["==", ["get", "id"], ""];
                map.addLayer(layer);
            }

            const clearHover = () => {
                map.setFilter("network-hover", ["==", ["get", "id"], ""]);
                popup.remove();
                map.getCanvas().style.cursor = "";
            };
            const move = (event: maplibre.MapLayerMouseEvent) => {
                const properties = event.features?.[0]?.properties;
                if (typeof properties?.id !== "string") {
                    clearHover();
                    return;
                }
                map.setFilter("network-hover", ["==", ["get", "id"], properties.id]);
                content.textContent = properties.title;
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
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
            map.on("mousemove", "network-hit-area", move);
            map.on("mouseleave", "network-hit-area", clearHover);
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
                minWidth: 0, width: "100%", aspectRatio: "16 / 9", mb: 3,
                "& .maplibregl-ctrl-top-left": { maxWidth: "calc(100% - 10px)", maxHeight: "calc(100% - 10px)", overflowY: "auto", overscrollBehavior: "contain" },
                "& .loop-legend": { p: 1, bgcolor: "background.paper", color: "text.primary", textAlign: "left", fontSize: 12 },
                "& .loop-legend summary": { cursor: "pointer", fontWeight: 600 },
                "& .loop-legend ul": { listStyle: "none", p: 0, m: "6px 0 0" },
                "& .loop-legend li": { display: "flex", alignItems: "center", gap: 1, py: 0.25 },
                "& .loop-legend li span": { width: 20, height: 4, borderRadius: 1, flexShrink: 0 }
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
        <Box component="section" sx={{ mt: 1, textAlign: "left" }}>
            <CycleMap />
            <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>Park Connectors</Typography>
            <TableContainer component={Paper} tabIndex={0} role="region" aria-label="Park connectors" sx={{ maxHeight: "80vh", overflowY: "auto", scrollBehavior: "smooth", mb: 1, bgcolor: "action.hover" }}>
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
        </Box>
    )
}

function CyclingTowns({ videos }: { videos: VideoType[] }) {
    return (
        <Box component="section" sx={{ mt: 3, textAlign: "left" }}>
            <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>Cycling Towns</Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label="Cycling towns">
                    <TableBody>
                        {videos.map(video => (
                            <TableRow key={video.videoId} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`} underline="none" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}>
                                        {video.title}
                                        <ArrowOutwardIcon fontSize="small" aria-hidden="true" />
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>
        </Box>
    )
}
