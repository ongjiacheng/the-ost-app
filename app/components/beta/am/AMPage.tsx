import type { FeatureCollection } from "geojson";
import { Container } from "@mui/material";
import { buildPCIndex, pcHref } from "../../../lib/pc/catalog";
import { useCycleMap } from "../../../maps/beta/useCycleMap";
import { BrowseCard, BrowseGrid } from "../shared/Browse";
import { CapletText } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import Section from "../shared/Section";
import type { Video } from "../../../lib/video";

function CycleNetwork({ network }: { network: FeatureCollection }) {
    const { container } = useCycleMap({ network }), rows = buildPCIndex(network);
    return (
        <>
            <Section title="Explore Park Connectors">
                <MapView containerRef={container} ariaLabel="Park Connector network map" overview />
            </Section>
            <Section title="Park Connectors" sx={{ mt: 3 }}>
                <BrowseGrid label="Park Connectors" empty={!rows.length} message="No Park Connectors available.">
                    {rows.map(([id, name]) => <BrowseCard key={id} title={name} to={pcHref(id)} />)}
                </BrowseGrid>
            </Section>
        </>
    );
}

type Props = { mode: "walk" | "cycle"; videos: Video[]; network?: FeatureCollection };

export default function AMPage({ mode, videos, network }: Props) {
    const cycle = mode === "cycle", title = cycle ? "Cycle" : "Walk";
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: title }]} title={title}
                description={cycle ? "Explore the Park Connector (PC) map or choose a cycling video below."
                    : "Explore walking transfers between stations."}
            />
            {cycle && network && <CycleNetwork network={network} />}
            <Section title={cycle ? "Cycling Towns" : "Walking Transfers"} sx={cycle ? { mt: 3 } : undefined}>
                <BrowseGrid label={cycle ? "Cycling towns" : "Walking transfers"} empty={!videos.length} message="No videos available.">
                    {videos.map(video => <BrowseCard
                        key={video.videoId} title={<CapletText text={video.title} stations={!cycle} />}
                        href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}
                    />)}
                </BrowseGrid>
            </Section>
        </Container>
    );
}
