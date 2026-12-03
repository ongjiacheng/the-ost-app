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
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";

import type { Route } from "./+types/cycle";
import type { VideoType } from "../types";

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
    return { bikethrough, cyclingTours };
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
            <Typography component="h2" variant="h5" sx={{ mb: 1 }}>Park Connectors</Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label="PCs">
                    <TableBody>
                        {pcns.map(({ name, slug, video }) => (
                            <TableRow key={`${video.videoId}-${name}`}>
                                <TableCell sx={{ p: 0, borderColor: "divider" }}>
                                    <Link component={RouterLink} to={`/pc/${slug}`} underline="none" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, px: 2.5, py: 1.75, fontWeight: 500, "&:hover": { bgcolor: "action.hover" }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "-2px" } }}>
                                        {name}
                                        <ArrowForwardIcon fontSize="small" aria-hidden="true" />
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

function CyclingTowns({ videos }: { videos: VideoType[] }) {
    return (
        <Box component="section" sx={{ mt: 3, textAlign: "left" }}>
            <Typography component="h2" variant="h5" sx={{ mb: 1 }}>Cycling Towns</Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label="Cycling towns">
                    <TableBody>
                        {videos.map(video => (
                            <TableRow key={video.videoId}>
                                <TableCell sx={{ p: 0, borderColor: "divider" }}>
                                    <Link href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`} underline="none" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 2, px: 2.5, py: 1.75, fontWeight: 500, "&:hover": { bgcolor: "action.hover" }, "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: "-2px" } }}>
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
