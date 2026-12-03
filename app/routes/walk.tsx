import Container from "@mui/material/Container";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import DirectionsWalkIcon from "@mui/icons-material/DirectionsWalk";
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

import type { Route } from "./+types/walk";
import type { VideoType } from "../types";

export function meta() {
    return [{ title: "Walk | One Stop Transport" }];
}

export async function loader() {
    const walkingTours = await fetch("https://storage.googleapis.com/the-ost-app/walking_tours.json")
        .then(response => response.json())
        .catch(error => {
            console.error("Failed to fetch walking tours", error);
            throw error;
        }) as VideoType[];
    return { walkingTours };
}

export default function Walk({
    loaderData: { walkingTours }
}: Route.ComponentProps) {
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">Walk</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", sm: "left" }, py: 2 }}>
                <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", sm: "flex-start" }, gap: 1 }}>
                    Walk<DirectionsWalkIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Discover walking transfers between stations.</Typography>
            </Box>
            <WalkingTransfers videos={walkingTours} />
        </Container>
    )
}

function WalkingTransfers({ videos }: { videos: VideoType[] }) {
    return (
        <Box component="section" sx={{ mt: 1, textAlign: "left" }}>
            <Typography component="h2" variant="h5" sx={{ mb: 1 }}>Walking Transfers</Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label="Walking transfers">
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