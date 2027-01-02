import { useState } from "react";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import { Box, Collapse, IconButton, Link, TableCell, TableRow, Typography } from "@mui/material";
import { nodeHref } from "../../lib/transport";
import PlaybackTable from "../shared/PlaybackTable";
import { PlaybackRow } from "../shared/PlaybackTable";
import { BusCaplet, StationCaplet } from "../shared/Caplet";
import { Link as RouterLink } from "react-router";
import BusStopDetails from "./BusStopDetails";
import type { BusCall, BusService } from "../../lib/bus";
import type { PlaybackStatus } from "../../lib/transport";

type Props = {
    route: BusCall[]; service: BusService; now: number; statuses: PlaybackStatus[]; target?: number;
    onPlay?: (start: number) => void;
};

export default function BusCalls({ route, service, now, statuses, target, onPlay }: Props) {
    return (
        <PlaybackTable calls={route} statuses={statuses} target={target} header={<>
            <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
            <TableCell align="center">km</TableCell>
            <TableCell align="center">Code</TableCell>
            <TableCell align="left">Name</TableCell>
            <TableCell align="left">Station</TableCell>
            <TableCell />
        </>}>
            {(stop, index, status, active) => (
                <BusCallRow
                    key={`${stop.Direction}-${stop.StopSequence}`} stop={stop} previous={route[index - 1]}
                    service={service} now={now} status={status} active={active}
                    play={onPlay && stop.time !== undefined ? () => onPlay(stop.time!) : undefined}
                />
            )}
        </PlaybackTable>
    );
}

function BusCallRow({ stop, previous, service, now, status, active, play }: {
    stop: BusCall; previous?: BusCall; service: BusService; now: number; status: PlaybackStatus; active: boolean; play?: () => void;
}) {
    const [open, setOpen] = useState(false);
    return (
        <>
            {(!previous || previous.RoadName !== stop.RoadName) && (
                <TableRow><TableCell align="center" colSpan={7}><Typography>{stop.RoadName}</Typography></TableCell></TableRow>
            )}
            <PlaybackRow active={active} status={status} selected={open} onSelect={() => setOpen(prev => !prev)} play={play}>
                <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{stop.StopSequence}</TableCell>
                <TableCell align="center">{stop.Distance.toFixed(1)}</TableCell>
                <TableCell align="center"><BusCaplet code={stop.code} to={nodeHref("stop", stop.code)} /></TableCell>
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
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <IconButton
                        aria-label={`Details for ${stop.name}, direction ${stop.Direction}, visit ${stop.visit}`}
                        aria-expanded={open} size="small" onClick={() => setOpen(prev => !prev)}
                    >
                        {open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                    </IconButton>
                </TableCell>
            </PlaybackRow>
            <TableRow>
                <TableCell colSpan={7} sx={{ p: 0, borderBottom: 0 }}>
                    <Collapse in={open} unmountOnExit>
                        <BusStopDetails stop={stop} service={service} now={now} />
                    </Collapse>
                </TableCell>
            </TableRow>
        </>
    );
}
