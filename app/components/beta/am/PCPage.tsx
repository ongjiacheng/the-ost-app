import { Box, Chip, Container, Link, Stack, TableCell } from "@mui/material";
import { usePCService } from "../../../hooks/beta/usePCService";
import { pcHref, pcThemeMap } from "../../../lib/pc/catalog";
import { formatClock } from "../../../lib/time";
import { nodeHref } from "../../../lib/transport";
import { usePCMap, type PCMapOptions } from "../../../maps/beta/usePCMap";
import Tabs from "../../Tabs";
import { CapletText } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { PageLink as RouterLink } from "../shared/PageLink";
import PlaybackTable, { PlaybackRow } from "../shared/PlaybackTable";
import { MediaLayout } from "../shared/Section";
import Video from "../shared/Video";
import type { loadPC } from "../../../server/pc.server";

function PCMap(props: PCMapOptions) {
    const { container } = usePCMap(props);
    return <MapView containerRef={container} />;
}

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
                    <PCMap id={pc.id} network={network} tracks={dir.tracks} linked={adjacent} onPlay={play} current={current} />
                )}
                <Video
                    key={`${pc.id}-${dir.bound}`} id={pc.video_id} iframe={iframe} title={pc.title}
                    published={pc.published_at} start={start} autoplay={autoplay}
                />
            </MediaLayout>
            <Box sx={{ mt: 3 }}>
                <PlaybackTable calls={calls} statuses={statuses} header={<>
                    <TableCell align="center">Time</TableCell>
                    <TableCell align="left">Connections</TableCell>
                </>}>
                    {({ time, entries }, _, status, active) => (
                        <PlaybackRow key={time} active={active} status={status} play={() => play(time)}>
                            <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>{formatClock(time)}</TableCell>
                            <TableCell align="left">
                                {entries.map(({ station, text, link }, i) => (
                                    <Box key={i}>
                                        {station ? (
                                            <Link component={RouterLink} to={nodeHref("station", station)} underline="hover">
                                                <CapletText text={text} />
                                            </Link>
                                        ) : link ? (
                                            <Link
                                                component={RouterLink} to={pcHref(link.id)}
                                                state={{ time: link.time, autoplay: true }} underline="hover"
                                            >
                                                {text}
                                            </Link>
                                        ) : text}
                                    </Box>
                                ))}
                            </TableCell>
                        </PlaybackRow>
                    )}
                </PlaybackTable>
            </Box>
        </Container>
    );
}
