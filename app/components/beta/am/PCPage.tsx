import { Box, Chip, Container, Link, TableCell } from "@mui/material";
import { usePC } from "../../../hooks/beta/usePC";
import { pcHref, pcThemeMap } from "../../../lib/pc/catalog";
import { formatClock } from "../../../lib/time";
import { nodeHref } from "../../../lib/transport";
import { usePCMap } from "../../../maps/beta/usePCMap";
import Tabs from "../../Tabs";
import { CapletText } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { PageLink as RouterLink } from "../shared/PageLink";
import PlaybackTable, { PlaybackRow } from "../shared/PlaybackTable";
import { MediaLayout } from "../shared/Section";
import Video from "../shared/Video";
import type { loadPC } from "../../../server/pc.server";

export default function PCPage({ data }: { data: Awaited<ReturnType<typeof loadPC>> }) {
    const { pc, network, description } = data;
    const { dir, start, iframe, play, select, autoplay, calls, adjacent, current, statuses } = usePC(data);
    const map = usePCMap({ id: pc.id, network, tracks: dir.tracks, linked: adjacent, current, onPlay: play });
    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Cycle", to: "/cycle" }, { label: pc.title }]}
                title={pc.title} description={description}
                action={pc.direction.length > 1 && (
                    <Tabs
                        ariaLabel="Direction" value={dir.bound}
                        options={pc.direction.map(({ bound }) => ({ value: bound, label: bound }))}
                        onChange={select}
                    />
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
                {dir.tracks.length > 0 && <MapView ref={map} />}
                <Video
                    key={`${pc.id}-${dir.bound}`} id={pc.video_id} ref={iframe} title={pc.title}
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
                                            <Link component={RouterLink} to={nodeHref("station", station)}>
                                                <CapletText text={text} />
                                            </Link>
                                        ) : link ? (
                                            <Link
                                                component={RouterLink} to={pcHref(link.id)}
                                                state={{ time: link.time, autoplay: true }}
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
