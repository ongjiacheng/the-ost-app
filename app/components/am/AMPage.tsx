import { useMemo, useState } from "react";
import type { FeatureCollection } from "geojson";
import { Box, Container, Typography } from "@mui/material";
import { slugifyStation } from "../../lib/format";
import { buildPCBrowse, pcHref, pcThemeMap } from "../../lib/pc";
import { resolveStation } from "../../lib/train";
import { useCycleMap } from "../../maps/usePCMap";
import { BrowseCard, BrowseCategories, BrowseGrid } from "../shared/Browse";
import { CapletText, StationCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import Section from "../shared/Section";
import type { Video } from "../../lib/transport";

function WalkingTitle({ text }: { text: string }) {
    const parts = text.split(/\s+(?:→|->|to|[-–—])\s+/i).map(part => resolveStation(
        part.match(/\b(?:[A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/)?.[0]
            ?? slugifyStation(part.replace(/\b(?:MRT|LRT|Station|Walk(?:ing)?|from)\b/gi, ""))
    ));
    if (parts.length !== 2 || !parts[0] || !parts[1]) return <CapletText text={text} />;
    return (
        <Box component="span" sx={{ display: "inline-block" }}>
            <Box component="span" sx={{ display: "block" }}><StationCaplet code={parts[0].codes} /> {parts[0].name}</Box>
            <Box component="span" sx={{ display: "block", textAlign: "center", color: "text.secondary" }}>↓</Box>
            <Box component="span" sx={{ display: "block" }}><StationCaplet code={parts[1].codes} /> {parts[1].name}</Box>
        </Box>
    );
}

export default function AMPage({ videos, network }: { videos: Video[]; network?: FeatureCollection }) {
    const cycle = Boolean(network), title = cycle ? "Cycle" : "Walk";
    const [route, setRoute] = useState("all"), [search, setSearch] = useState("");
    const { routes, rows, network: filtered } = useMemo(() => buildPCBrowse(network, route, search), [network, route, search]);
    const map = useCycleMap(filtered, pcThemeMap[route]);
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
                        <BrowseCategories
                            label="Park connector route" value={route} search={search} placeholder="Search park connectors"
                            onSearch={setSearch} onChange={setRoute} options={[
                                { value: "all", label: "All" },
                                ...routes.map(name => ({
                                    value: name,
                                    label: pcThemeMap[name] ? (
                                        <Box component="span" sx={{ display: "inline-flex", alignItems: "center", gap: 1 }}>
                                            <Box
                                                component="span"
                                                sx={{ width: "1rem", height: "1rem", borderRadius: "50%",
                                                    bgcolor: pcThemeMap[name].light, flexShrink: 0 }}
                                            />
                                            {name}
                                        </Box>
                                    ) : name,
                                })),
                            ]}
                        >
                            {!rows.length ? <Typography role="status" sx={{ py: 3 }}>No matching park connectors.</Typography> : (
                                <BrowseGrid label="Park Connectors">
                                    {rows.map(({ id, title: name, routes: list }) => <BrowseCard
                                        key={id} title={name} to={pcHref(id)}
                                        badge={list.length > 0 && list.map(item => (
                                            <Box
                                                key={item} component="span" title={item} aria-label={item}
                                                sx={{ width: "1rem", height: "1rem", borderRadius: "50%",
                                                    bgcolor: pcThemeMap[item]?.light ?? "primary.main", flexShrink: 0 }}
                                            />
                                        ))}
                                    />)}
                                </BrowseGrid>
                            )}
                        </BrowseCategories>
                    </Section>
                </>
            )}
            <Section title={cycle ? "Cycling Towns" : "Walking Transfers"} sx={cycle ? { mt: 3 } : undefined}>
                {!videos.length ? <Typography role="status">No videos available.</Typography> : (
                    <BrowseGrid label={cycle ? "Cycling Towns" : "Walking Transfers"}>
                        {videos.map(video => <BrowseCard
                            key={video.videoId} title={cycle ? <CapletText text={video.title} /> : <WalkingTitle text={video.title} />}
                            href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}
                        />)}
                    </BrowseGrid>
                )}
            </Section>
        </Container>
    );
}
