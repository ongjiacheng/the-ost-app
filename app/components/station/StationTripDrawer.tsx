import { Fragment, useEffect, useMemo, useRef } from "react";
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
import { formatClock, formatTime } from "../../lib/time";
import PlatformCaplet from "../caplet/PlatformCaplet";
import StationCaplet from "../caplet/StationCaplet";

import type { TrainPatternType, TrainRunType } from "../../types";

type Stop = { stop: string; arrival: number; departure: number; platform: string };
type Leg = { key: string; pattern: TrainPatternType; visit: TrainRunType; stops: Stop[]; focus: number; start: number; end: number };

export type StationTripDrawerProps = {
    selected: { code: string; trip: number; run: number; departure: number } | null;
    trips: TrainPatternType[];
    time: number;
    names: Map<string, { name: string }>;
    onClose: () => void;
};

export default function StationTripDrawer({ selected, trips, time, names, onClose }: StationTripDrawerProps) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = useMemo(() => {
        if (!selected) return;
        const { trip, run, code, departure } = selected, pattern = trips[trip], visit = pattern?.runs[run];
        if (!pattern || !visit) return;
        const seen = new Set<string>();
        let head: [number, number] = [trip, run];
        while (true) {
            const key = `${head[0]}:${head[1]}`, prev = trips[head[0]]?.runs[head[1]]?.[3];
            if (!prev || seen.has(key)) break;
            seen.add(key);
            head = prev;
        }
        const legs: Leg[] = [];
        seen.clear();
        let cur: [number, number] | null | undefined = head;
        while (cur) {
            const key = `${cur[0]}:${cur[1]}`;
            if (seen.has(key)) break;
            seen.add(key);
            const entry: TrainPatternType | undefined = trips[cur[0]], item: TrainRunType | undefined = entry?.runs[cur[1]];
            if (!entry || !item) break;
            const all = entry.stops.map(([stop, arr, dep, platform], i): Stop => ({
                stop, platform,
                arrival: (i === 0 && item[2] != null ? item[2] : item[0] + arr) * 1000,
                departure: (item[0] + dep) * 1000,
            }));
            const next = item[4] ? trips[item[4][0]] : undefined, follow = item[4] ? next?.runs[item[4][1]] : undefined;
            const first = next?.stops[0], last = all.at(-1);
            const same = Boolean(
                first && follow && last && first[0] === last.stop && first[3] === last.platform
                && (follow[0] + first[1]) * 1000 === last.arrival && (follow[0] + first[2]) * 1000 === last.departure
            );
            const stops = same ? all.slice(0, -1) : all;
            let focus = -1;
            if (cur[0] === trip && cur[1] === run) {
                const hit = stops.findIndex((row, i) => row.stop === code && (i === all.length - 1 ? row.arrival : row.departure) === departure);
                focus = hit >= 0 ? hit : stops.findIndex(row => row.stop === code);
            }
            legs.push({ key, pattern: entry, visit: item, stops, focus, start: all[0].departure, end: all.at(-1)!.arrival });
            cur = item[4];
        }
        return { pattern, visit, legs };
    }, [selected, trips]);
    useEffect(() => { if (selected) requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" })); }, [selected]);
    const tail = data?.pattern.stops.at(-1)?.[0];
    return (
        <Drawer
            anchor="bottom" open={Boolean(data)} onClose={onClose}
            slotProps={{ paper: { sx: { maxHeight: "70dvh", borderTopLeftRadius: 12, borderTopRightRadius: 12 } } }}
        >
            {data && (
                <>
                    <Stack
                        direction="row"
                        sx={{ alignItems: "center", justifyContent: "space-between", px: 2, py: 1, borderBottom: 1, borderColor: "divider" }}
                    >
                        <Typography
                            component="div" variant="subtitle1"
                            sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", columnGap: 0.75, fontWeight: 600 }}
                        >
                            {Number.isFinite(data.visit[1]) && `${data.visit[1]} to`}
                            {tail && data.pattern.name.startsWith(`${tail} `)
                                ? <><StationCaplet code={tail} />{data.pattern.name.slice(tail.length + 1)}</>
                                : data.pattern.name}
                        </Typography>
                        <IconButton size="small" aria-label="Close" onClick={onClose}><CloseIcon fontSize="small" /></IconButton>
                    </Stack>
                    <Box sx={{ overflow: "auto" }}>
                        <Table
                            size="small" stickyHeader aria-label="Trip timings"
                            sx={{ "& .MuiTableCell-stickyHeader": { bgcolor: "background.paper", backgroundImage: "var(--Paper-overlay)" } }}
                        >
                            <TableHead>
                                <TableRow>
                                    <TableCell align="center">Platform</TableCell>
                                    <TableCell>Station</TableCell>
                                    <TableCell align="center">Time</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {data.legs.map(leg => {
                                    const end = leg.pattern.stops.at(-1)?.[0];
                                    return (
                                        <Fragment key={leg.key}>
                                            {data.legs.length > 1 && (
                                                <TableRow sx={{ bgcolor: "action.hover" }}>
                                                    <TableCell sx={{ py: 0.5 }} />
                                                    <TableCell sx={{ py: 0.5, fontWeight: 600 }}>
                                                        <Box
                                                            component="span"
                                                            sx={{
                                                                display: "inline-flex", flexWrap: "wrap", alignItems: "center",
                                                                columnGap: "0.5em", rowGap: "0.25em",
                                                            }}
                                                        >
                                                            To{" "}
                                                            {end && leg.pattern.name.startsWith(`${end} `)
                                                                ? <><StationCaplet code={end} />{leg.pattern.name.slice(end.length + 1)}</>
                                                                : leg.pattern.name}
                                                        </Box>
                                                    </TableCell>
                                                    <TableCell
                                                        align="center"
                                                        sx={{ py: 0.5, fontFamily: "monospace", whiteSpace: "nowrap", color: "text.secondary" }}
                                                    >
                                                        <Typography variant="caption" sx={{ fontFamily: "inherit" }}>
                                                            {formatTime(leg.start)}–{formatTime(leg.end)}
                                                        </Typography>
                                                    </TableCell>
                                                </TableRow>
                                            )}
                                            {leg.stops.map(({ stop, arrival, departure, platform }, i) => {
                                                const last = leg.stops.length === leg.pattern.stops.length && i === leg.stops.length - 1;
                                                const passed = (last ? arrival : departure) + 6000 <= time;
                                                const depart = !last && (departure <= time || arrival + 6000 <= time);
                                                const target = depart ? departure : arrival, seconds = Math.ceil((target - time) / 1000);
                                                const later = seconds > 5999, name = names.get(stop)?.name, stamp = formatTime(target);
                                                return (
                                                    <TableRow
                                                        key={`${leg.key}-${stop}-${i}`} ref={i === leg.focus ? anchor : undefined}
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
                                                                {passed ? "Departed" : `${depart ? "Departs" : "Arrives"}${later ? "" : ` ${stamp}`}`}
                                                            </Typography>
                                                            <Box>{passed || later ? stamp : seconds <= 0 ? "Now" : formatClock(seconds, true)}</Box>
                                                        </TableCell>
                                                    </TableRow>
                                                );
                                            })}
                                        </Fragment>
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
