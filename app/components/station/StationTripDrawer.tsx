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
import PlatformCaplet from "../caplet/PlatformCaplet";
import StationCaplet from "../caplet/StationCaplet";

import type { TrainPatternType, TrainRunType } from "../../types";

type Stop = { stop: string; arrival: number; departure: number; platform: string };

function expand(trips: TrainPatternType[], trip: number, run: number, code: string, departure: number) {
    const pattern = trips[trip], visit = pattern?.runs[run];
    if (!pattern || !visit) return;
    const map = (entry: TrainPatternType, item: TrainRunType): Stop[] => entry.stops.map(([stop, arr, dep, platform], i) => ({
        stop, platform,
        arrival: (i === 0 && item[2] != null ? item[2] : item[0] + arr) * 1000,
        departure: (item[0] + dep) * 1000,
    }));
    const rows = map(pattern, visit);
    const hit = rows.findIndex((row, i) => row.stop === code && (i === rows.length - 1 ? row.arrival : row.departure) === departure);
    const focus = hit >= 0 ? hit : Math.max(0, rows.findIndex(row => row.stop === code));
    const center = rows[focus], before = rows.slice(0, focus), ahead = rows.slice(focus + 1);
    const prev = before.at(-1)?.stop ?? (visit[3] ? trips[visit[3][0]]?.stops.at(-2)?.[0] : undefined);
    const next = ahead[0]?.stop ?? (visit[4] ? trips[visit[4][0]]?.stops[1]?.[0] : undefined);

    const back = (list: Stop[], link?: [number, number] | null) => {
        for (let i = list.length - 1; i >= 0; i--) {
            if (list[i].stop !== code) continue;
            const prior = i > 0 ? list[i - 1].stop : link ? trips[link[0]]?.stops.at(-2)?.[0] : undefined;
            if (!prev || prior === prev) return list.slice(i);
        }
    };
    const fwd = (list: Stop[], link?: [number, number] | null) => {
        for (let i = 0; i < list.length; i++) {
            if (list[i].stop !== code) continue;
            const after = i + 1 < list.length ? list[i + 1].stop : link ? trips[link[0]]?.stops[1]?.[0] : undefined;
            if (!next || after === next) return list.slice(0, i + 1);
        }
    };

    let head = before, cur = visit;
    for (let k = 0; k < 4 && !back(head, cur[3]) && cur[3]; k++) {
        const entry = trips[cur[3][0]], item = entry?.runs[cur[3][1]];
        if (!entry || !item) break;
        const more = map(entry, item);
        (head[0] ?? center).arrival = more.at(-1)!.arrival;
        head = [...more.slice(0, -1), ...head];
        cur = item;
    }
    head = back(head, cur[3]) ?? head;

    let tail = ahead;
    cur = visit;
    for (let k = 0; k < 4 && !fwd(tail, cur[4]) && cur[4]; k++) {
        const entry = trips[cur[4][0]], item = entry?.runs[cur[4][1]];
        if (!entry || !item) break;
        const more = map(entry, item);
        (tail.at(-1) ?? center).departure = more[0].departure;
        tail = [...tail, ...more.slice(1)];
        cur = item;
    }
    const trimmed = fwd(tail, cur[4]);
    tail = trimmed ?? tail;
    return { pattern, visit, stops: [...head, center, ...tail], focus: head.length, continued: Boolean(trimmed || cur[4]) };
}

export type StationTripDrawerProps = {
    selected: { code: string; trip: number; run: number; departure: number } | null;
    trips: TrainPatternType[];
    time: number;
    names: Map<string, { name: string }>;
    onClose: () => void;
};

export default function StationTripDrawer({ selected, trips, time, names, onClose }: StationTripDrawerProps) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = selected ? expand(trips, selected.trip, selected.run, selected.code, selected.departure) : undefined;
    useEffect(() => { if (selected) requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" })); }, [selected]);
    const end = data?.pattern.stops.at(-1)?.[0];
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
                            {end && data.pattern.name.startsWith(`${end} `)
                                ? <><StationCaplet code={end} />{data.pattern.name.slice(end.length + 1)}</>
                                : data.pattern.name}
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
                                {data.stops.map(({ stop, arrival, departure, platform }, i) => {
                                    const last = !data.continued && i === data.stops.length - 1;
                                    const passed = (last ? arrival : departure) + 6000 <= time;
                                    const depart = !last && (departure <= time || arrival + 6000 <= time);
                                    const target = depart ? departure : arrival, seconds = Math.ceil((target - time) / 1000);
                                    const name = names.get(stop)?.name, clock = new Date(target + 28_800_000).toISOString().slice(11, 16);
                                    return (
                                        <TableRow
                                            key={`${stop}-${i}`} ref={i === data.focus ? anchor : undefined}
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
