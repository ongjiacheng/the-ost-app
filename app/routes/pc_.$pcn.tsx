import CardMedia from "@mui/material/CardMedia";
import Container from "@mui/material/Container";
import Typography from "@mui/material/Typography";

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

        return names
            .filter(name => !["Bishan-to-City", "Queenstown-to-City", "Geylang-to-City"].includes(name))
            .map(name => ({
                name: sharedSuffix ? `${name.replace(/ Park Connectors$/, "")} Park Connector` : name,
                video
            }));
    });
    const pcn = pcns.find(item => item.name.toLowerCase().replaceAll(" ", "-") === params.pcn);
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
            <Typography variant="h3">{name}</Typography>
            <CardMedia
                component="iframe"
                title={video.title}
                src={`https://www.youtube.com/embed/${encodeURIComponent(video.videoId)}`}
                sx={{ width: "100%", aspectRatio: "16 / 9", border: 0 }}
                allowFullScreen
            />
        </Container>
    );
}
