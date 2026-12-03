import CardMedia from "@mui/material/CardMedia";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";

import type { VideoType } from "../types";
import type { Route } from "./+types/pc_.$pcn";

export async function loader({ params }: Route.LoaderArgs) {
    const response = await fetch("https://storage.googleapis.com/the-ost-app/bikethrough.json");
    if (!response.ok) {
        throw new Response("Failed to fetch park connector videos", { status: response.status });
    }

    const videos = await response.json() as VideoType[];
    const pcns = videos.flatMap(video => {
        const names = video.title.split(" & ");
        const sharedSuffix = names.length > 1 && names[names.length - 1].endsWith(" Park Connectors");
        return names.map(name => ({
            name: (sharedSuffix ? `${name.replace(/ Park Connectors$/, "")} Park Connector` : name).replace(/Park Connector/gi, "PC"),
            video
        }));
    });
    const pcn = pcns.find(item => item.name.toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "") === params.pcn);
    if (!pcn) {
        throw new Response("Park connector not found", { status: 404 });
    }

    return { pcn };
}

export function meta({ loaderData }: Route.MetaArgs) {
    return [{ title: `${loaderData.pcn.name} | One Stop Transport` }];
}

export default function ParkConnector({ loaderData: { pcn: { name, video } } }: Route.ComponentProps) {
    return (
        <Container>
            <Breadcrumbs aria-label="Breadcrumb" maxItems={3} sx={{ textAlign: "left" }}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/cycle" underline="hover">Cycle</Link>
                <Typography color="text.primary" aria-current="page">{name}</Typography>
            </Breadcrumbs>
            <Box sx={{ py: 2, textAlign: { xs: "center", sm: "left" } }}>
                <Typography component="h1" variant="h3" sx={{ py: 0 }}>{name}</Typography>
            </Box>
            <CardMedia
                component="iframe"
                title={name}
                src={`https://www.youtube.com/embed/${encodeURIComponent(video.videoId)}`}
                sx={{ width: "100%", aspectRatio: "16 / 9", border: 0 }}
                allowFullScreen
            />
        </Container>
    );
}
