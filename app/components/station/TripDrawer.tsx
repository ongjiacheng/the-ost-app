import { useEffect, useRef } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";

import { slugifyStation } from "../../lib/format";
import { formatClock } from "../../lib/time";
import PlatformCaplet from "../PlatformCaplet";
import StationCaplet from "../StationCaplet";

import type { TrainPatternType } from "../../types";

export type TripDrawerProps = {
    code?: string;
    trip?: TrainPatternType;
    visit?: TrainPatternType["runs"][number];
    time: number;
    names: Map<string, { name: string }>;
    onClose: () => void;
};

export default function TripDrawer({ code, trip, visit, time, names, onClose }: TripDrawerProps) {
    const anchor = useRef<HTMLTableRowElement>(null);
    useEffect(() => { if (visit) requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" })); }, [code, trip, visit]);
    const tail = trip?.stops.at(-1)?.[0];
    return (
        <Drawer
            anchor="bottom" open={Boolean(trip && visit)} onClose={onClose}
            slotProps={{ paper: { sx: { maxHeight: "70vh", borderTopLeftRadius: 12, borderTopRightRadius: 12 } } }}
        >
            {trip && visit && (
                <>
                    <Stack
                        direction="row"
                        sx={{ alignItems: "center", justifyContent: "space-between", px: 2, py: 1, borderBottom: 1, borderColor: "divider" }}
                    >
                        <Typography
                            component="div" variant="subtitle1"
                            sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 0.75, fontWeight: 600 }}
                        >
                            {Number.isFinite(visit[1]) && `${visit[1]} to`}
                            {tail && trip.name.startsWith(`${tail} `)
                                ? <><StationCaplet code={tail} />{trip.name.slice(tail.length + 1)}</>
                                : trip.name}
                        </Typography>
                        <IconButton size="small" aria-label="Close" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
                    </Stack>
                    <Box sx={{ overflow: "auto" }}>
                        <Table size="small" stickyHeader aria-label="Trip timings">
                            <TableHead>
                                <TableRow>
                                    <TableCell align="center">Platform</TableCell>
                                    <TableCell>Station</TableCell>
                                    <TableCell align="center">Time</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {trip.stops.map(([stop, arr, dep, platform], i) => {
                                    const arrival = (i === 0 && visit[2] !== undefined ? visit[2] : visit[0] + arr) * 1000;
                                    const departure = (visit[0] + dep) * 1000, end = i === trip.stops.length - 1;
                                    const passed = (end ? arrival : departure) + 6000 <= time;
                                    const depart = !end && (departure <= time || arrival + 6000 <= time);
                                    const target = depart ? departure : arrival, seconds = Math.ceil((target - time) / 1000);
                                    const name = names.get(stop)?.name, clock = new Date(target + 28_800_000).toISOString().slice(11, 16);
                                    return (
                                        <TableRow
                                            key={`${stop}-${i}`} ref={stop === code ? anchor : undefined}
                                            sx={{ opacity: passed ? 0.5 : 1 }}
                                        >
                                            <TableCell align="center"><PlatformCaplet code={stop} platform={platform} /></TableCell>
                                            <TableCell>
                                                {name ? (
                                                    <Link
                                                        component={RouterLink} to={`/station/${slugifyStation(name)}`}
                                                        onClick={onClose} underline="hover"
                                                        sx={{
                                                            display: "inline-flex", flexWrap: "wrap", alignItems: "center",
                                                            columnGap: "0.5em", rowGap: "0.25em",
                                                        }}
                                                    >
                                                        <StationCaplet code={stop} />{name}
                                                    </Link>
                                                ) : <StationCaplet code={stop} />}
                                            </TableCell>
                                            <TableCell
                                                align="center"
                                                sx={theme => ({
                                                    fontFamily: "monospace", whiteSpace: "nowrap",
                                                    color: passed ? "text.secondary" : depart ? "secondary.main" : "primary.main",
                                                    ...theme.applyStyles("dark", {
                                                        color: passed ? "text.secondary" : depart ? "secondary.light" : "primary.light",
                                                    }),
                                                })}
                                            >
                                                <Typography component="div" variant="caption">
                                                    {passed ? "Passed" : `${depart ? "Departs" : "Arrives"} ${clock}`}
                                                </Typography>
                                                <Box>{passed ? clock : seconds <= 0 ? "Now" : formatClock(seconds, true)}</Box>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })}
                            </TableBody>
                        </Table>
                    </Box>
                </>
            )}
        </Drawer>
    );
}
