import type { FeatureCollection } from "geojson";
import { Container, Typography } from "@mui/material";
import { buildPCIndex, pcHref } from "../../../lib/pc/catalog";
import { useCycleMap } from "../../../maps/beta/useCycleMap";
import { BrowseCard, BrowseGrid } from "../shared/Browse";
import { CapletText } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import Section from "../shared/Section";
import type { Video } from "../../../lib/video";

export default function AMPage({ videos, network }: { videos: Video[]; network?: FeatureCollection }) {
    const cycle = Boolean(network), title = cycle ? "Cycle" : "Walk", map = useCycleMap(network), rows = network ? buildPCIndex(network) : [];
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: title }]} title={title}
                description={cycle ? "Explore the park connector map or choose a cycling video below."
                    : "Explore walking transfers between stations."}
            />
            {cycle && (
                <>
                    <Section title="Explore Park Connectors">
                        <MapView ref={map} label="Park connector network map" variant="overview" />
                    </Section>
                    <Section title="Park Connectors" sx={{ mt: 3 }}>
                        {!rows.length ? <Typography role="status">No park connectors available.</Typography> : (
                            <BrowseGrid label="Park Connectors">
                                {rows.map(([id, name]) => <BrowseCard key={id} title={name} to={pcHref(id)} />)}
                            </BrowseGrid>
                        )}
                    </Section>
                </>
            )}
            <Section title={cycle ? "Cycling Towns" : "Walking Transfers"} sx={cycle ? { mt: 3 } : undefined}>
                {!videos.length ? <Typography role="status">No videos available.</Typography> : (
                    <BrowseGrid label={cycle ? "Cycling Towns" : "Walking Transfers"}>
                        {videos.map(video => <BrowseCard
                            key={video.videoId} title={<CapletText text={video.title} stations={!cycle} />}
                            href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}
                        />)}
                    </BrowseGrid>
                )}
            </Section>
        </Container>
    );
}
