import { useEffect } from "react";

import Container from "@mui/material/Container";
import DirectionsWalkIcon from "@mui/icons-material/DirectionsWalk";

import Header from "../components/Header";
import VideoTable from "../components/VideoTable";
import { loadCache, setCache } from "../lib/cache";
import { fetchJson } from "../server/storage";

import type { VideoType } from "../types";
import type { Route } from "./+types/walk";

export function meta() {
    return [{ title: "Walk | One Stop Transport" }];
}

export async function loader() {
    return { videos: (await fetchJson<VideoType[]>("walking_tours.json", { error: "Failed to fetch walking tours" }))! };
}

export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) { return loadCache("walk", serverLoader); }

export default function Walk({ loaderData }: Route.ComponentProps) {
    const { videos } = loaderData;
    useEffect(() => { setCache("walk", loaderData); }, [loaderData]);
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Walk" }]}
                title="Walk"
                icon={<DirectionsWalkIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
            />
            <VideoTable title="Walking Transfers" ariaLabel="Walking transfers" videos={videos} />
        </Container>
    );
}
