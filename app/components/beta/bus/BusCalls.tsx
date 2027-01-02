import { PageLink as RouterLink } from "../shared/PageLink";
import { Fragment } from "react";
import { Box, Link, Radio, TableCell, TableRow, Typography } from "@mui/material";
import { nodeHref } from "../../../lib/transport";
import PlaybackTable, { PlaybackRow } from "../shared/PlaybackTable";
import { StationCaplet, StopCaplet } from "../shared/Caplet";
import type { BusCall } from "../../../lib/bus/types";
import type { PlaybackStatus } from "../../../lib/video";

type Props = {
    route: BusCall[]; statuses: PlaybackStatus[]; target?: number; selected?: number;
    onPlay?: (start: number) => void; onSelect: (call: BusCall) => void;
};

export default function BusCalls({ route, statuses, target, selected, onPlay, onSelect }: Props) {
    return (
        <PlaybackTable calls={route} statuses={statuses} target={target} header={<>
            <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
            <TableCell align="center">km</TableCell>
            <TableCell align="center">Code</TableCell>
            <TableCell align="left">Name</TableCell>
            <TableCell align="left">Station</TableCell>
            <TableCell />
        </>}>
            {(stop, index, status, active) => <Fragment key={`${stop.Direction}-${stop.StopSequence}`}>
                {(!route[index - 1] || route[index - 1].RoadName !== stop.RoadName) && (
                    <TableRow><TableCell align="center" colSpan={7}><Typography>{stop.RoadName}</Typography></TableCell></TableRow>
                )}
                <PlaybackRow
                    active={active} status={status} selected={selected === stop.id} onSelect={() => onSelect(stop)}
                    play={onPlay && stop.time !== undefined ? () => onPlay(stop.time!) : undefined}
                >
                    <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{stop.StopSequence}</TableCell>
                    <TableCell align="center">{stop.Distance.toFixed(1)}</TableCell>
                    <TableCell align="center"><StopCaplet code={stop.code} to={nodeHref("stop", stop.code)} /></TableCell>
                    <TableCell align="left" sx={{ overflowWrap: "anywhere" }}>
                        <Link component={RouterLink} to={nodeHref("stop", stop.code)}>{stop.name}</Link>
                    </TableCell>
                    <TableCell align="left">
                        {stop.StnCode.map((codes, index) => <Box key={`${codes}-${index}`}>
                            <Link component={RouterLink} to={nodeHref("station", stop.StnName[index])}>
                                <StationCaplet code={codes} stack />
                            </Link>
                        </Box>)}
                    </TableCell>
                    <TableCell align="center">
                        <Radio
                            checked={selected === stop.id} onChange={() => onSelect(stop)} name="selected-stop"
                            value={`${stop.Direction}-${stop.StopSequence}`} size="small"
                            slotProps={{ input: { "aria-label": `Details for ${stop.name}, direction ${stop.Direction}, visit ${stop.visit}` } }}
                        />
                    </TableCell>
                </PlaybackRow>
            </Fragment>}
        </PlaybackTable>
    );
}
