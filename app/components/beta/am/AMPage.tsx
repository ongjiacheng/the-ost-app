import type { ReactNode } from "react";
import { Container } from "@mui/material";
import Header from "../layout/Header";
import Section from "../layout/Section";
import VideoCards from "../video/VideoCards";
import type { Video } from "../../../lib/video";

type Props = { mode: "walk" | "cycle"; videos: Video[]; children?: ReactNode };

export default function AMPage({ mode, videos, children }: Props) {
    const cycle = mode === "cycle", title = cycle ? "Cycle" : "Walk";
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: title }]} title={title}
                description={cycle ? "Explore the Park Connector (PC) map or choose a cycling video below."
                    : "Explore walking transfers between stations."}
            />
            {cycle ? <Section title="Explore Park Connectors">{children}</Section> : children}
            <VideoCards
                title={cycle ? "Cycling Towns" : "Walking Transfers"} ariaLabel={cycle ? "Cycling towns" : "Walking transfers"}
                videos={videos} stations={!cycle} sx={cycle ? { mt: 3 } : undefined}
            />
        </Container>
    );
}
