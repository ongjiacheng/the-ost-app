import { Box, Chip, Container, Stack } from "@mui/material";
import { usePCService } from "../../../hooks/beta/usePCService";
import { pcThemeMap } from "../../../lib/pc/catalog";
import Header from "../layout/Header";
import MediaLayout from "../layout/MediaLayout";
import Tabs from "../../Tabs";
import Video from "../video/Video";
import PCCalls from "./PCCalls";
import PCMap from "./PCMap";
import type { loadPC } from "../../../server/pc.server";

export default function PCPage({ data }: { data: Awaited<ReturnType<typeof loadPC>> }) {
    const { pc, network, description } = data;
    const { dir, start, iframe, play, select, autoplay, calls, adjacent, current, statuses } = usePCService(data);
    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Cycle", to: "/cycle" }, { label: pc.title }]}
                title={pc.title} description={description}
                action={pc.direction.length > 1 && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Tabs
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
            <MediaLayout>
                {dir.tracks.length > 0 && (
                    <PCMap
                        id={pc.id} network={network} tracks={dir.tracks} linked={adjacent} onPlay={play}
                        current={current}
                    />
                )}
                <Video
                    key={`${pc.id}-${dir.bound}`} id={pc.video_id} iframe={iframe} title={pc.title}
                    published={pc.published_at} start={start} autoplay={autoplay}
                />
            </MediaLayout>
            <Box sx={{ mt: 3 }}><PCCalls calls={calls} onPlay={play} statuses={statuses} /></Box>
        </Container>
    );
}
