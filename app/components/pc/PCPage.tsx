import { useMemo } from "react";
import { Box, Chip, Container, Stack, Typography } from "@mui/material";
import { usePCPlayback } from "../../hooks/usePCPlayback";
import { buildPCCalls, buildPCLinks, getPCPosition, getPCStatuses } from "../../lib/pc/calls";
import { pcThemeMap } from "../../lib/pc/catalog";
import Header from "../layout/Header";
import Toggle from "../Toggle";
import Video from "../video/Video";
import PCCalls from "./PCCalls";
import PCMap from "./PCMap";
import type { loadPC } from "../../server/pc.server";

export default function PCPage({ data }: { data: Awaited<ReturnType<typeof loadPC>> }) {
    const { pc, linked, network, description } = data;
    const { dir, start, time, iframe, play, select, autoplay } = usePCPlayback(pc);
    const calls = useMemo(() => buildPCCalls(pc.labels, dir), [pc.labels, dir]);
    const adjacent = useMemo(() => buildPCLinks(dir, calls, linked), [dir, calls, linked]);
    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Cycle", to: "/cycle" }, { label: pc.title }]}
                title={pc.title}
                action={pc.direction.length > 1 && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Toggle
                            ariaLabel="Direction" value={dir.bound}
                            options={pc.direction.map(({ bound }) => ({ value: bound, label: bound }))}
                            onChange={select}
                        />
                    </Stack>
                )}
            >
                {pc.routes.names.map(route => (
                    <Chip
                        key={route} label={route}
                        sx={theme => ({
                            borderRadius: 1, fontSize: "1rem",
                            bgcolor: pcThemeMap[route]?.light ?? theme.palette.primary.main, color: theme.palette.common.black,
                            ...theme.applyStyles("dark", {
                                bgcolor: pcThemeMap[route]?.dark ?? theme.palette.primary.main, color: theme.palette.common.white,
                            }),
                        })}
                    />
                ))}
            </Header>
            <Typography component="p" sx={{ color: "text.secondary", textAlign: { xs: "center", sm: "left" } }}>{description}</Typography>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                {dir.tracks.length > 0 && (
                    <PCMap
                        id={pc.id} network={network} tracks={dir.tracks} linked={adjacent} onPlay={play}
                        current={getPCPosition(dir.tracks, time)}
                    />
                )}
                <Video
                    key={`${pc.id}-${dir.bound}`} id={pc.video_id} iframe={iframe} title={pc.title}
                    published={pc.published_at} start={start} autoplay={autoplay}
                />
            </Stack>
            <Box sx={{ mt: 1 }}><PCCalls calls={calls} onPlay={play} statuses={getPCStatuses(calls, time)} /></Box>
        </Container>
    );
}
