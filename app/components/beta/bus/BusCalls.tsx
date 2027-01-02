import { PageLink as RouterLink } from "../shared/PageLink";
import { Fragment } from "react";
import { Box, Link, Radio, TableCell, TableRow, Typography } from "@mui/material";
import { nodeHref } from "../../../lib/transport";
import PlaybackTable, { PlaybackRow } from "../shared/PlaybackTable";
import { StationCaplet, StopCaplet } from "../shared/Caplet";
import type { BusCall } from "../../../lib/bus/types";
import type { PlaybackStatus } from "../../../lib/video";

type Props = {
    target?: number; selected?: number; playable?: boolean; route: BusCall[];
    onPlay: (start: number) => void; onSelect: (call: BusCall) => void; statuses: PlaybackStatus[];
};

export default function BusCalls({ route, onPlay, onSelect, statuses, target, selected, playable = true }: Props) {
    return (
        <PlaybackTable calls={route} statuses={statuses} target={target} header={<>
            <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
            <TableCell align="center">km</TableCell>
            <TableCell align="center">Code</TableCell>
            <TableCell align="left">Name</TableCell>
            <TableCell align="left">Station</TableCell>
            <TableCell sx={{ px: { xs: 0.25, sm: 0.75 } }} />
        </>}>
            {(stop, index, status, active) => <Fragment key={`${stop.Direction}-${stop.StopSequence}`}>
                {(!route[index - 1] || route[index - 1].RoadName !== stop.RoadName) && (
                    <TableRow><TableCell align="center" colSpan={7}><Typography>{stop.RoadName}</Typography></TableCell></TableRow>
                )}
                <PlaybackRow
                    active={active} status={status} selected={selected === stop.id} onSelect={() => onSelect(stop)}
                    play={playable && stop.time !== undefined ? () => onPlay(stop.time!) : undefined}
                >
                    <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{stop.StopSequence}</TableCell>
                    <TableCell align="center">{stop.Distance.toFixed(1)}</TableCell>
                    <TableCell align="center"><StopCaplet code={stop.code} to={nodeHref("stop", stop.code)} /></TableCell>
                    <TableCell align="left" sx={{ overflowWrap: "anywhere" }}>
                        <Link component={RouterLink} to={nodeHref("stop", stop.code)} underline="hover">{stop.name}</Link>
                        {stop.repeated && <Typography component="div" variant="caption">Visit {stop.visit}</Typography>}
                    </TableCell>
                    <TableCell align="left">
                        {stop.StnCode.map((codes, index) => <Box key={`${codes}-${index}`}>
                            <Link component={RouterLink} to={nodeHref("station", stop.StnName[index])} underline="hover">
                                <StationCaplet code={codes} vertical="xs" />
                            </Link>
                        </Box>)}
                    </TableCell>
                    <TableCell align="center" sx={{ px: { xs: 0.25, sm: 0.75 } }}>
                        <Radio
                            checked={selected === stop.id} onChange={() => onSelect(stop)} name="selected-stop"
                            value={`${stop.Direction}-${stop.StopSequence}`} size="small" sx={{ p: { xs: 0.25, sm: 0.5 } }}
                            slotProps={{ input: { "aria-label": `Details for ${stop.name}, direction ${stop.Direction}, visit ${stop.visit}` } }}
                        />
                    </TableCell>
                </PlaybackRow>
            </Fragment>}
        </PlaybackTable>
    );
}
