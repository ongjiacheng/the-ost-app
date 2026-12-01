import Card from "@mui/material/Card";
import CardMedia from "@mui/material/CardMedia";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Typography from "@mui/material/Typography";

import type { Route } from "./+types/walk";
import { useState } from "react";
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

function Video({ video }: { video: VideoType }) {
    const [playing, setPlaying] = useState(false);

    return (
        <Card>
            {playing ? (
                <CardMedia
                    component="iframe"
                    src={`https://www.youtube.com/embed/${video.videoId}`}
                    sx={{ width: "100%", aspectRatio: "16 / 9", border: 0 }}
                />

            ) : (
                <CardMedia
                    component="img"
                    image={`https://i.ytimg.com/vi/${video.videoId}/sddefault.jpg`}
                    alt={video.title}
                    sx={{ aspectRatio: "16 / 9", border: 0, width: "100%" }}
                    onClick={() => setPlaying(true)}
                />
            )}
        </Card >
    )
}

export default function Walk({
    loaderData: { walkingTours }
}: Route.ComponentProps) {
    const videos = [walkingTours];
    const titles = ["Walking Transfers"];

    return (
        <Container>
            <Typography variant="h2">Walk</Typography>
            {videos.map((series, i) => (
                <Container>
                    <Typography variant="h4">{titles[i]}</Typography>
                    <Grid container spacing={2} sx={{ py: 2 }}>
                        {series.map(video => (
                            <Grid size={{ xs: 12, sm: 6, md: 4 }} key={video.position}>
                                <Video video={video} />
                            </Grid>
                        ))}
                    </Grid>
                </Container>
            ))}
        </Container>
    )
}