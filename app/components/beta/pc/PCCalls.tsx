import { PageLink as RouterLink } from "../layout/PageLink";
import { Box, Link, TableCell } from "@mui/material";
import { pcHref } from "../../../lib/pc/catalog";
import { formatClock } from "../../../lib/time";
import { nodeHref } from "../../../lib/transport";
import CapletText from "../caplet/CapletText";
import PlaybackTable, { PlaybackRow } from "../video/PlaybackTable";
import type { PCCall } from "../../../lib/pc/types";
import type { PlaybackStatus } from "../../../lib/video";

type Props = { calls: PCCall[]; onPlay: (start: number) => void; statuses: PlaybackStatus[] };

export default function PCCalls({ calls, onPlay, statuses }: Props) {
    return (
        <PlaybackTable calls={calls} statuses={statuses} header={<>
            <TableCell align="center">Time</TableCell>
            <TableCell align="left">Connections</TableCell>
        </>}>
            {({ time, entries }, _, status, active) => (
                <PlaybackRow key={time} active={active} status={status} play={() => onPlay(time)}>
                    <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>{formatClock(time)}</TableCell>
                    <TableCell align="left">
                        {entries.map(({ station, text, link }, i) => (
                            <Box key={i}>
                                {station ? (
                                    <Link component={RouterLink} to={nodeHref("station", station)} underline="hover">
                                        <CapletText text={text} />
                                    </Link>
                                ) : link ? (
                                    <Link component={RouterLink} to={pcHref(link.id)} state={{ time: link.time, autoplay: true }} underline="hover">
                                        {text}
                                    </Link>
                                ) : text}
                            </Box>
                        ))}
                    </TableCell>
                </PlaybackRow>
            )}
        </PlaybackTable>
    );
}
