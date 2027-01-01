import type { ReactNode } from "react";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";
import DirectionsWalkIcon from "@mui/icons-material/DirectionsWalk";
import Container from "@mui/material/Container";
import Header from "../layout/Header";
import VideoTable from "../video/VideoTable";
import type { Video } from "../../lib/video";

type Props = { mode: "walk" | "cycle"; videos: Video[]; children?: ReactNode };

export default function AMPage({ mode, videos, children }: Props) {
    const cycle = mode === "cycle", title = cycle ? "Cycle" : "Walk", Icon = cycle ? DirectionsBikeIcon : DirectionsWalkIcon;
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: title }]} title={title}
                icon={<Icon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
            />
            {children}
            <VideoTable
                title={cycle ? "Cycling Towns" : "Walking Transfers"} ariaLabel={cycle ? "Cycling towns" : "Walking transfers"}
                videos={videos} sx={cycle ? { mt: 3 } : undefined}
            />
        </Container>
    );
}
