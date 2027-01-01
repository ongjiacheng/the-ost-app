import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import ButtonBase from "@mui/material/ButtonBase";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";

import groups from "../../assets/stations.json";
import { CROWD_TTL, fetchTrainCrowd } from "../../lib/cache";
import { compareNumeric, slugifyStation } from "../../lib/format";
import { formatClock, getDayType, getSgtMidnight } from "../../lib/time";
import { trainLoadMap } from "../../lib/train";
import PlatformCaplet from "../caplet/PlatformCaplet";
import StationCaplet from "../caplet/StationCaplet";
import Toggle from "../Toggle";
import StationTripDrawer from "./StationTripDrawer";

import type { Theme } from "@mui/material/styles";
import type { TrainCrowdType, TrainPatternType, TrainScheduleType, TrainTimingType } from "../../types";

const graph = new Map(groups.flatMap(group => group.stations.flatMap(({ english, code }) =>
    code.split(" ").map(id => [id, { name: english, previous: [] as string[], next: [] as string[] }] as const)
)));
for (const prefix of new Set([...graph.keys()].map(code => code.slice(0, 2)))) {
    const path = [...graph.keys()].filter(code => code.startsWith(prefix));
    if (["SE", "SW", "PE", "PW"].includes(prefix)) { path.unshift(prefix[0] + "TC"); path.push(prefix[0] + "TC"); }
    for (let i = 1; i < path.length; i++) { graph.get(path[i - 1])!.next.push(path[i]); graph.get(path[i])!.previous.push(path[i - 1]); }
}
for (const [from, to, side] of [["CC34", "CC4", "previous"], ["BP13", "BP6", "next"]] as const) {
    graph.get(from)!.next.push(to);
    graph.get(to)![side].push(from);
}

const columns = ["WD", "SAT", "SUN"] as const;
const tone = (depart: boolean) => (theme: Theme) => ({
    color: depart ? "secondary.main" : "primary.main",
    ...theme.applyStyles("dark", { color: depart ? "secondary.light" : "primary.light" }),
});

export type StationTimingsProps = {
    station: {
        codes: string[];
        lines: string[];
        weekly: (NonNullable<TrainScheduleType["timings"]>[string][number] & { code: string; to?: string; regular: boolean })[];
        timings: (TrainTimingType & { to?: string; via?: string; regular: boolean })[];
    };
    trips: TrainPatternType[];
    now: number;
};

export default function StationTimings({ station, trips, now }: StationTimingsProps) {
    const [time, setTime] = useState(now), [selection, setWeekly] = useState<boolean>();
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});
    const [selected, setSelected] = useState<{ code: string; trip: number; run: number; departure: number } | null>(null);
    const midnight = getSgtMidnight(time / 1000) * 1000, { lines, codes } = station, refresh = Math.floor(time / CROWD_TTL);
    const schedules = codes.map(code => {
        const timings = station.timings.filter(row => row.code === code);
        const day = timings.find(row => row.day < midnight && row.last + 6000 > time)?.day ?? midnight;
        const entries = timings.filter(row => row.day === day).map(row => ({
            week: undefined as typeof station.weekly[number] | undefined, ...row,
            times: row.trains.filter(train => train.departure + 6000 > time && train.arrival <= time + 5_999_000),
        }));
        return { code, day, entries };
    });
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length));

    useEffect(() => { const timer = setInterval(() => setTime(Date.now()), 1000); return () => clearInterval(timer); }, []);
    useEffect(() => {
        if (!lines.length) return;
        const controller = new AbortController();
        fetchTrainCrowd(lines, controller.signal)
            .then(data => { if (!controller.signal.aborted) setCrowd(data); })
            .catch(() => { if (!controller.signal.aborted) setCrowd({}); });
        return () => controller.abort();
    }, [lines, refresh]);

    return (
        <Paper
            component="section" aria-label="Train schedules"
            sx={{ maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}
        >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                <Toggle
                    ariaLabel="Train schedules" value={weekly} onChange={setWeekly}
                    options={[{ value: false, label: "Next" }, { value: true, label: "First / Last" }]}
                    sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                />
                <Typography>Train</Typography>
            </Stack>
            <Box tabIndex={0} sx={{ overflowY: "auto", px: 1 }}>
                {schedules.map(({ code, day, entries: daily }) => {
                    const entries = weekly ? daily.filter(row => !row.terminating && !row.hidden) : daily.flatMap(row => {
                        if (!row.times.length) return [];
                        if (!row.platform.includes("/")) return [{ ...row, times: row.times.slice(0, 3) }];
                        const lanes: typeof row.times[] = [];
                        for (const train of row.times) {
                            const lane = lanes.find(slot => slot.at(-1)!.departure <= train.arrival);
                            if (lane) lane.push(train); else lanes.push([train]);
                        }
                        return lanes.filter(lane => row.times.indexOf(lane[0]) < 3).map(lane => ({ ...row, times: lane.slice(0, 3) }));
                    });
                    const date = new Date(day + 28_800_000), current = getDayType(day);
                    if (weekly) {
                        for (const row of station.weekly.filter(item => item.code === code)) {
                            const match = entries.find(item =>
                                item.platform === row.platform && item.destination === row.destination
                                && item.via === row.via && Boolean(item.terminating) === Boolean(row.terminating)
                            );
                            if (match) match.week = row;
                            else entries.push({ ...row, day, first: 0, last: 0, trains: [], times: [], week: row });
                        }
                        const ending = (row: typeof entries[number]) => {
                            if (row.last) return (Math.floor((row.last - day) / 60_000) + 1260) % 1440;
                            const value = row.week?.[current]?.[1] ?? columns.map(key => row.week?.[key]?.[1]).find(Boolean);
                            return value ? (Number(value.slice(0, 2)) * 60 + Number(value.slice(2)) + 1260) % 1440 : Infinity;
                        };
                        entries.sort((a, b) =>
                            compareNumeric(a.platform, b.platform) || ending(a) - ending(b) || a.destination.localeCompare(b.destination)
                        );
                    } else {
                        entries.sort((a, b) =>
                            compareNumeric(a.platform, b.platform) || Math.max(time, a.times[0].arrival) - Math.max(time, b.times[0].arrival)
                            || a.times[0].departure - b.times[0].departure
                        );
                    }
                    const comparable = weekly && entries.some(row => row.week?.[current]);
                    const departures = weekly ? entries.map(({ first, last, regular, week }) =>
                        [first, last].map((value, i) => {
                            if (!i && !regular) return;
                            const original = week?.[current]?.[i].replace(/^(..)(..)$/, "$1:$2");
                            const actual = value ? new Date(value + 28_800_000).toISOString().slice(11, 16) : undefined;
                            if (!comparable || original === actual) return { actual };
                            const minutes = original ? Number(original.slice(0, 2)) * 60 + Number(original.slice(3)) : 0;
                            const delta = (Math.floor((value - day) / 60_000) - minutes + 2160) % 1440 - 720;
                            return { actual, original, color: actual && (!original || (i ? delta > 0 : delta < 0)) ? "success.main" : "error.main" };
                        })
                    ) : [];
                    const rows: number[] = [];
                    for (let i = entries.length - 1; i >= 0; i--) rows[i] = entries[i].platform === entries[i + 1]?.platform ? rows[i + 1] + 1 : 1;
                    const level = crowd[code]?.CrowdLevel ?? "NA";
                    return (
                        <Box key={code} sx={{ py: 1, textAlign: "center" }}>
                            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 1 }}>
                                {(["previous", "next"] as const).map(side => (
                                    <Stack key={side} sx={{
                                        flex: 1, overflowWrap: "anywhere", order: side === "previous" ? -1 : 1,
                                        textAlign: side === "previous" ? "left" : "right",
                                    }}>
                                        {graph.get(code)?.[side].map(id => (
                                            <Link
                                                key={id} component={RouterLink} to={`/station/${slugifyStation(graph.get(id)!.name)}`}
                                                underline="hover" sx={{
                                                    display: "flex", alignItems: "center",
                                                    flexDirection: side === "previous" ? "row" : "row-reverse", gap: 0.5,
                                                }}
                                            >
                                                {side === "previous" ? <ArrowBackIcon fontSize="small" /> : <ArrowForwardIcon fontSize="small" />}
                                                <Stack component="span" sx={{ alignItems: side === "next" ? "flex-end" : "flex-start" }}>
                                                    <StationCaplet code={id} />
                                                    <Typography component="span" variant="caption">{graph.get(id)!.name}</Typography>
                                                </Stack>
                                            </Link>
                                        ))}
                                    </Stack>
                                ))}
                                <Stack
                                    direction={{ xs: "column", sm: "row" }}
                                    sx={{ alignItems: "center", maxWidth: "40%", columnGap: 1, rowGap: 0.75 }}
                                >
                                    <StationCaplet code={code} />
                                    <Chip
                                        size="small" sx={{ height: "auto", minHeight: 24, "& .MuiChip-label": { whiteSpace: "normal", py: 0.25 } }}
                                        label={level === "NA" ? "Crowd Unavailable" : `${trainLoadMap[level].label} Crowd`}
                                        color={level === "l" ? "success" : level === "m" ? "warning" : level === "h" ? "error" : "default"}
                                    />
                                </Stack>
                            </Stack>
                            {!entries.length ? <Typography>{weekly ? "Schedule Unavailable" : "Next Train Unavailable"}</Typography> : (
                                <Box sx={{ overflowX: "auto" }}>
                                    <Table
                                        size="small" aria-label={`Train timings for ${code}`}
                                        sx={{ "& .MuiTableCell-root:not(.MuiTableCell-alignLeft)": { textAlign: "center" } }}
                                    >
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Platform</TableCell>
                                            <TableCell>To</TableCell>
                                            {weekly ? columns.map(key => (
                                                <TableCell
                                                    key={key}
                                                    sx={{ whiteSpace: "nowrap", bgcolor: key === current ? "action.selected" : undefined }}
                                                >
                                                    {key === current && departures.some(pair => pair.some(item => item?.color))
                                                        ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
                                                        : { WD: "Mon–Fri", SAT: "Sat", SUN: "Sun / PH" }[key]}
                                                </TableCell>
                                            )) : <TableCell colSpan={3}>Next</TableCell>}
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {entries.map(({
                                            platform, destination, to, via, terminating, hidden, times, first, last, regular, week,
                                        }, index) => (
                                            <TableRow key={`${platform}-${destination}-${via}-${terminating ?? false}-${index}`}>
                                                {entries[index - 1]?.platform !== platform && (
                                                    <TableCell rowSpan={rows[index]} sx={{ verticalAlign: "middle" }}>
                                                        <PlatformCaplet code={code} platform={platform} />
                                                    </TableCell>
                                                )}
                                                <TableCell component="th" scope="row">
                                                    {terminating ? <Box component="span" sx={tone(true)}>Do Not Board</Box> : (
                                                        <>
                                                            {via && <Typography component="div" variant="inherit">{destination} via</Typography>}
                                                            {to ? (
                                                                <Link
                                                                    component={RouterLink} to={`/station/${slugifyStation(graph.get(to)!.name)}`}
                                                                    underline="hover"
                                                                    sx={{
                                                                        display: "inline-flex", flexWrap: "wrap", alignItems: "center",
                                                                        justifyContent: "center", columnGap: "0.5em", rowGap: "0.25em",
                                                                    }}
                                                                >
                                                                    <StationCaplet code={to} />{via ? graph.get(via)!.name : destination}
                                                                </Link>
                                                            ) : destination}
                                                        </>
                                                    )}
                                                </TableCell>
                                                {weekly ? columns.map(key => (
                                                    <TableCell
                                                        key={key}
                                                        sx={{ fontFamily: "monospace", bgcolor: key === current ? "action.selected" : undefined }}
                                                    >
                                                        {departures[index].map((item, i) => key !== current ? (
                                                            <Box key={i}>{(item && week?.[key]?.[i].replace(/^(..)(..)$/, "$1:$2")) ?? "—"}</Box>
                                                        ) : (
                                                            <Box key={i} sx={{ whiteSpace: "nowrap" }}>
                                                                {item?.original && <del>{item.original}</del>}{" "}
                                                                {item?.color
                                                                    ? <Box component="strong" sx={{ color: item.color }}>{item.actual ?? "—"}</Box>
                                                                    : item?.actual ?? "—"}
                                                            </Box>
                                                        ))}
                                                    </TableCell>
                                                )) : [0, 1, 2].map(i => {
                                                    const train = times[i];
                                                    if (!train) return <TableCell key={i}>—</TableCell>;
                                                    const status = !terminating && (train.departure <= time || train.arrival + 6000 <= time)
                                                        ? "Departs" : "Arrives";
                                                    const seconds = Math.ceil(
                                                        ((status === "Departs" ? train.departure : train.arrival) - time) / 1000
                                                    );
                                                    return (
                                                        <TableCell
                                                            key={i}
                                                            sx={[{ p: 0.5, fontFamily: "monospace", whiteSpace: "pre" }, tone(status === "Departs")]}
                                                        >
                                                            <ButtonBase
                                                                onClick={() => trips[train.trip]?.runs[train.run] && setSelected({
                                                                    code, trip: train.trip, run: train.run, departure: train.departure,
                                                                })}
                                                                sx={{
                                                                    display: "block", width: "100%", borderRadius: 1, px: 0.5, py: 0.25,
                                                                    color: "inherit", font: "inherit", "&:hover": { bgcolor: "action.hover" },
                                                                }}
                                                            >
                                                                <Typography component="div" variant="caption">{status}</Typography>
                                                                <Box sx={{ minWidth: "3.5rem", textAlign: "center" }}>
                                                                    {((seconds - 1) % 4 + 4) % 4 >= 2 && !terminating && !hidden && (
                                                                        train.departure === last && "Last"
                                                                        || regular && train.departure === first && "First"
                                                                    ) || (seconds <= 0 ? "Now" : formatClock(seconds, true))}
                                                                </Box>
                                                            </ButtonBase>
                                                        </TableCell>
                                                    );
                                                })}
                                            </TableRow>
                                        ))}
                                        </TableBody>
                                    </Table>
                                </Box>
                            )}
                        </Box>
                    );
                })}
            </Box>
            <StationTripDrawer
                selected={selected} trips={trips} time={time} names={graph} onClose={() => setSelected(null)}
            />
        </Paper>
    );
}
