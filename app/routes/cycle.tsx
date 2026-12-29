import { Link as RouterLink, useLoaderData, useNavigate } from "react-router";

import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import { useTheme } from "@mui/material/styles";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";

import * as maplibre from "maplibre-gl";

import Header from "../components/Header";
import MapView from "../components/MapView";
import VideoTable from "../components/VideoTable";
import { useMapLibre } from "../hooks/useMapLibre";
import { compareNumeric } from "../lib/format";
import { fetchJson } from "../server/storage";

import type { FeatureCollection } from "geojson";
import type { VideoType } from "../types";
import type { Route } from "./+types/cycle";

export function meta() {
    return [{ title: "Cycle | One Stop Transport" }];
}

export async function loader() {
    const [videos, network] = await Promise.all([
        fetchJson<VideoType[]>("cycling_tours.json", { error: "Failed to fetch cycling tours" }),
        fetchJson<FeatureCollection>("bikethrough.geojson", { error: "Failed to fetch park connector map" }),
    ]);
    return { videos: videos!, network: network! };
}

export default function Cycle({ loaderData: { network, videos } }: Route.ComponentProps) {
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Cycle" }]} title="Cycle"
                icon={<DirectionsBikeIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
            />
            <ParkConnectors network={network} />
            <VideoTable title="Cycling Towns" ariaLabel="Cycling towns" videos={videos} sx={{ mt: 3 }} />
        </Container>
    );
}

function CycleMap() {
    const { network } = useLoaderData<typeof loader>();
    const navigate = useNavigate();
    const { palette } = useTheme();

    const { container } = useMapLibre({
        dep: network,
        onLoad: map => {
            const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
            const content = document.createElement("div");
            content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";

            map.addSource("network", { type: "geojson", data: network });
            for (const [id, width] of [["network-lines", 4], ["network-hover", 5], ["network-hit-area", 10]] as const) {
                const layer: maplibre.LineLayerSpecification = {
                    id,
                    type: "line",
                    source: "network",
                    layout: { "line-cap": "round", "line-join": "round" },
                    paint: {
                        "line-color": palette.primary.main,
                        "line-width": width,
                        "line-offset": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 0, 12, -1, 18, -8],
                        "line-opacity": id === "network-hit-area" ? 0 : 1,
                    },
                };
                if (id === "network-hover") layer.filter = ["==", ["get", "id"], ""];
                map.addLayer(layer);
            }
            map.addImage("network-arrow", {
                width: 7,
                height: 7,
                data: new Uint8Array(
                    [...["...#...", "....#..", ".....#.", "#######", ".....#.", "....#..", "...#..."].join("")]
                        .flatMap(pixel => [255, 255, 255, pixel === "#" ? 255 : 0])
                ),
            });
            map.addLayer({
                id: "network-arrows",
                type: "symbol",
                source: "network",
                layout: {
                    "symbol-placement": "line",
                    "symbol-spacing": 160,
                    "icon-image": "network-arrow",
                    "icon-offset": [
                        "interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["literal", [0, 0]], 12, ["literal", [0, -1]], 18, ["literal", [0, -8]]
                    ],
                    "icon-keep-upright": false,
                    "icon-ignore-placement": true,
                },
                paint: { "icon-opacity": ["interpolate", ["linear"], ["zoom"], 10, 0, 22, 1] },
            });

            map.on("mousemove", "network-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const properties = event.features?.[0]?.properties;
                if (typeof properties?.id !== "string") return;
                map.setFilter("network-hover", ["==", ["get", "id"], properties.id]);
                content.textContent = `${properties.title} (${properties.bound})`;
                popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
                map.getCanvas().style.cursor = "pointer";
            });
            map.on("mouseleave", "network-hit-area", () => {
                map.setFilter("network-hover", ["==", ["get", "id"], ""]);
                popup.remove();
                map.getCanvas().style.cursor = "";
            });
            map.on("click", "network-hit-area", (event: maplibre.MapLayerMouseEvent) => {
                const properties = event.features?.[0]?.properties;
                if (typeof properties?.id !== "string") return;
                navigate(`/pc/${encodeURIComponent(properties.id)}`, {
                    state: { position: [event.lngLat.lng, event.lngLat.lat], bound: properties.bound, autoplay: true }
                });
            });

            return () => popup.remove();
        },
    });

    return <MapView containerRef={container} ariaLabel="Park connector network map" />;
}

function ParkConnectors({ network }: { network: FeatureCollection }) {
    const pcns = [...new Map(network.features.flatMap(({ properties }) =>
        typeof properties?.id === "string" && typeof properties.title === "string"
            ? [[properties.id, { name: properties.title, slug: encodeURIComponent(properties.id) }] as const]
            : []
    )).values()].sort((a, b) => compareNumeric(a.name, b.name));

    return (
        <Stack component="section" sx={{ textAlign: "left" }}>
            <CycleMap />
            <Typography component="h2" variant="h5" sx={{ mt: 3, mb: 1, textAlign: "center" }}>Park Connectors</Typography>
            <TableContainer
                component={Paper} tabIndex={0} role="region" aria-label="Park connectors"
                sx={{ maxHeight: "80vh", overflowY: "auto", scrollBehavior: "smooth", bgcolor: "action.hover" }}
            >
                <Table aria-label="PCs">
                    <TableBody>
                        {pcns.map(({ name, slug }) => (
                            <TableRow key={slug} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link
                                        component={RouterLink} to={`/pc/${slug}`} underline="none"
                                        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}
                                    >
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
    );
}
