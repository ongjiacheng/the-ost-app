import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Chip from "@mui/material/Chip";
import Typography from "@mui/material/Typography";

import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import DirectionsWalkIcon from "@mui/icons-material/DirectionsWalk";

import { lineMap, storageUrl } from "../constants";

import type { VideoType } from "../types";
import type { Route } from "./+types/walk";

export function meta() {
    return [{ title: "Walk | One Stop Transport" }];
}

export async function loader() {
    const walkingTours = await fetch(`${storageUrl}/walking_tours.json`)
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
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore walking transfers between stations.</Typography>
            </Box>
            <WalkingTransfers videos={walkingTours} />
        </Container>
    )
}

function WalkingTransfers({ videos }: { videos: VideoType[] }) {
    return (
        <Stack component="section" sx={{ textAlign: "left" }}>
            <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>Walking Transfers</Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label="Walking transfers">
                    <TableBody>
                        {videos.map(video => (
                            <TableRow key={video.videoId} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`} underline="none" sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}>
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
