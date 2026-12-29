import { useEffect, useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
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
import { crowdMap, holidays, lineMap } from "../../constants";
import { compareNumeric, slugifyStation } from "../../lib/format";
import { formatSgtTime, getSgtMidnight } from "../../lib/time";
import StationCaplet from "../StationCaplet";
import Toggle from "../Toggle";

import type { TrainCrowdType, TrainScheduleType, TrainTimingType } from "../../types";

const graph = new Map(groups.flatMap(group => group.stations.flatMap(({ english, code }) =>
    code.split(" ").map(id => [id, { name: english, previous: [] as string[], next: [] as string[] }] as const)
)));
for (const prefix of new Set([...graph.keys()].map(code => code.slice(0, 2)))) {
    const path = [...graph.keys()].filter(code => code.startsWith(prefix));
    if (["SE", "SW", "PE", "PW"].includes(prefix)) {
        path.unshift(prefix[0] + "TC");
        path.push(prefix[0] + "TC");
    }
    for (let i = 1; i < path.length; i++) {
        graph.get(path[i - 1])!.next.push(path[i]);
        graph.get(path[i])!.previous.push(path[i - 1]);
    }
}
for (const [from, to, side] of [["CC34", "CC4", "previous"], ["BP13", "BP6", "next"]] as const) {
    graph.get(from)!.next.push(to);
    graph.get(to)![side].push(from);
}

const columns = ["WD", "SAT", "SUN"] as const;

export type StationTimingsProps = {
    station: {
        codes: string[];
        lines: string[];
        weekly: (NonNullable<TrainScheduleType["timings"]>[string][number] & { code: string; to?: string; regular: boolean })[];
        timings: (TrainTimingType & { to?: string; via?: string; regular: boolean })[];
    };
    now: number;
};

export default function StationTimings({ station, now }: StationTimingsProps) {
    const [time, setTime] = useState(now);
    const [selection, setWeekly] = useState<boolean>();
    const [crowd, setCrowd] = useState<Record<string, TrainCrowdType>>({});
    const midnight = getSgtMidnight(time / 1000) * 1000;
    const { lines, codes } = station;
    const refresh = Math.floor(time / 600_000);
    const schedules = codes.map(code => {
        const timings = station.timings.filter(row => row.code === code);
        const day = timings.find(row => row.day < midnight && row.last + 6000 > time)?.day ?? midnight;
        const entries = timings.filter(row => row.day === day).map(row => ({
            week: undefined as typeof station.weekly[number] | undefined,
            ...row,
            times: row.trains.filter(train => train.departure + 6000 > time && train.arrival <= time + 3_600_000).slice(0, 3),
        }));
        return { code, day, entries };
    });
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length));

    useEffect(() => { const timer = setInterval(() => setTime(Date.now()), 1000); return () => clearInterval(timer); }, []);

    useEffect(() => {
        if (!lines.length) return;
        const query = new URLSearchParams(lines.map(code => ["Line", code]));
        for (const code of codes) query.append("Station", code);
        const controller = new AbortController();
        const { signal } = controller;
        fetch(`/api/train-crowd?${query}`, { signal })
            .then(response => {
                if (!response.ok) throw new Error(`Train crowd request failed: ${response.status}`);
                return response.json();
            })
            .then(data => { if (!signal.aborted) setCrowd(data); })
            .catch(() => { if (!signal.aborted) setCrowd({}); });
        return () => controller.abort();
    }, [lines, codes, refresh]);

    return (
        <Paper
            component="section"
            aria-label="Train schedules"
            sx={{ maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}
        >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                <Toggle
                    ariaLabel="Train schedules"
                    value={weekly}
                    options={[{ value: false, label: "Next" }, { value: true, label: "First / Last" }]}
                    onChange={setWeekly}
                    sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                />
                <Typography>Train</Typography>
            </Stack>
            <Box tabIndex={0} sx={{ overflow: "auto", px: 1 }}>
                {schedules.map(({ code, day, entries: daily }) => {
                    const entries = weekly ? daily : daily.filter(row => row.times.length);
                    const date = new Date(day + 28_800_000);
                    const current = holidays.includes(date.toISOString().slice(0, 10)) || !date.getUTCDay()
                        ? "SUN"
                        : date.getUTCDay() === 6 ? "SAT" : "WD";
                    if (weekly) {
                        for (const row of station.weekly.filter(item => item.code === code)) {
                            const match = entries.find(item =>
                                item.platform === row.platform &&
                                item.destination === row.destination &&
                                item.via === row.via &&
                                Boolean(item.terminating) === Boolean(row.terminating)
                            );
                            if (match) match.week = row;
                            else entries.push({ ...row, day, first: 0, last: 0, trains: [], times: [], week: row });
                        }
                        entries.sort((a, b) =>
                            compareNumeric(a.platform, b.platform) ||
                            Number(!["Anticlockwise", "Clockwise"].includes(a.destination))
                                - Number(!["Anticlockwise", "Clockwise"].includes(b.destination)) ||
                            Number(!a.to) - Number(!b.to) ||
                            compareNumeric(a.to ?? "", b.to ?? "") ||
                            a.destination.localeCompare(b.destination)
                        );
                    } else {
                        entries.sort((a, b) =>
                            compareNumeric(a.platform, b.platform) ||
                            Math.max(time, a.times[0].arrival) - Math.max(time, b.times[0].arrival) ||
                            a.times[0].departure - b.times[0].departure
                        );
                    }
                    const comparable = weekly && entries.some(row => row.week?.[current]);
                    const departures = weekly ? entries.map(({ first, last, regular, week }) =>
                        [first, last].map((value, i) => {
                            if (!i && !regular) return;
                            const original = week?.[current]?.[i].replace(/^(..)(..)$/, "$1:$2");
                            const actual = value ? formatSgtTime(value) : undefined;
                            if (!comparable || original === actual) return { actual };
                            const minutes = original ? Number(original.slice(0, 2)) * 60 + Number(original.slice(3)) : 0;
                            const delta = (Math.floor((value - day) / 60_000) - minutes + 2160) % 1440 - 720;
                            return { actual, original, color: actual && (!original || (i ? delta > 0 : delta < 0)) ? "success.main" : "error.main" };
                        })
                    ) : [];
                    const rows: number[] = [];
                    for (let i = entries.length - 1; i >= 0; i--)
                        rows[i] = entries[i].platform === entries[i + 1]?.platform ? rows[i + 1] + 1 : 1;
                    const { light } = lineMap[code.slice(0, 2)];
                    const level = crowd[code]?.CrowdLevel ?? "NA";
                    return (
                        <Box key={code} sx={{ py: 1, textAlign: "center" }}>
                            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 1 }}>
                                {(["previous", "next"] as const).map(side => (
                                    <Stack
                                        key={side}
                                        sx={{
                                            flex: 1,
                                            overflowWrap: "anywhere",
                                            order: side === "previous" ? -1 : 1,
                                            textAlign: side === "previous" ? "left" : "right",
                                        }}
                                    >
                                        {graph.get(code)?.[side].map(id => (
                                            <Link
                                                key={id}
                                                component={RouterLink}
                                                to={`/station/${slugifyStation(graph.get(id)!.name)}`}
                                                underline="hover"
                                                sx={{
                                                    display: "flex",
                                                    alignItems: "center",
                                                    flexDirection: side === "previous" ? "row" : "row-reverse",
                                                    gap: 0.5,
                                                }}
                                            >
                                                {side === "previous" ? <ArrowBackIcon fontSize="small" /> : <ArrowForwardIcon fontSize="small" />}
                                                <Stack component="span" sx={{ alignItems: side === "next" ? "flex-end" : "flex-start" }}>
                                                    <StationCaplet code={id} />{graph.get(id)!.name}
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
                                        size="small"
                                        sx={{ height: "auto", minHeight: 24, "& .MuiChip-label": { whiteSpace: "normal", py: 0.25 } }}
                                        label={level === "NA" ? "Crowd Unavailable" : `${crowdMap[level].label} Crowd`}
                                        color={level === "l" ? "success" : level === "m" ? "warning" : level === "h" ? "error" : "default"}
                                    />
                                </Stack>
                            </Stack>
                            {!entries.length ? <Typography>{weekly ? "Schedule Unavailable" : "Next Train Unavailable"}</Typography> : (
                                <Table
                                    size="small"
                                    aria-label={`Train timings for ${code}`}
                                    sx={{ "& .MuiTableCell-root:not(.MuiTableCell-alignLeft)": { textAlign: "center" } }}
                                >
                                    <TableHead>
                                        <TableRow>
                                            <TableCell>Platform</TableCell>
                                            <TableCell>To</TableCell>
                                            {weekly ? <>
                                                <TableCell />
                                                {columns.map(key => (
                                                    <TableCell
                                                        key={key}
                                                        sx={{ whiteSpace: "nowrap", bgcolor: key === current ? "action.selected" : undefined }}
                                                    >
                                                        {key === current && departures.some(pair => pair.some(item => item?.color))
                                                            ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
                                                            : { WD: "Mon–Fri", SAT: "Sat", SUN: "Sun / PH" }[key]}
                                                    </TableCell>
                                                ))}
                                            </> : <TableCell colSpan={3}>Next</TableCell>}
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {entries.map(({ platform, destination, to, via, terminating, times, first, last, regular, week }, index) => (
                                            <TableRow key={`${platform}-${destination}-${via}-${terminating ?? false}`}>
                                                {entries[index - 1]?.platform !== platform && (
                                                    <TableCell rowSpan={rows[index]} sx={{ verticalAlign: "middle" }}>
                                                        {platform ? (
                                                            <Stack direction="row" sx={{ justifyContent: "center", flexWrap: "wrap", gap: "0.25em" }}>
                                                                {platform.split("/").map(letter => (
                                                                    <Chip
                                                                        key={letter}
                                                                        size="small"
                                                                        label={letter.trim()}
                                                                        sx={{
                                                                            fontSize: "1em",
                                                                            width: "1.75em",
                                                                            height: "1.75em",
                                                                            borderRadius: "50%",
                                                                            "& .MuiChip-label": { px: 0 },
                                                                            bgcolor: light,
                                                                            color: ["CC", "CR", "CP"].includes(code.slice(0, 2)) ? "#222" : "#FFF",
                                                                        }}
                                                                    />
                                                                ))}
                                                            </Stack>
                                                        ) : "—"}
                                                    </TableCell>
                                                )}
                                                <TableCell component="th" scope="row">
                                                    {via && <Typography component="div" variant="inherit">{destination} via</Typography>}
                                                    {to ? (
                                                        <Link
                                                            component={RouterLink}
                                                            to={`/station/${slugifyStation(graph.get(to)!.name)}`}
                                                            underline="hover"
                                                            sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em" }}
                                                        >
                                                            <StationCaplet code={to} />
                                                            {via ? graph.get(via)!.name : destination}
                                                        </Link>
                                                    ) : destination}
                                                </TableCell>
                                                {weekly ? <>
                                                    <TableCell><Box>First</Box><Box>Last</Box></TableCell>
                                                    {columns.map(key => (
                                                        <TableCell
                                                            key={key}
                                                            sx={{ fontFamily: "monospace", bgcolor: key === current ? "action.selected" : undefined }}
                                                        >
                                                            {departures[index].map((item, i) => {
                                                                if (key !== current) {
                                                                    return (
                                                                        <Box key={i}>
                                                                            {(item && week?.[key]?.[i].replace(/^(..)(..)$/, "$1:$2")) ?? "—"}
                                                                        </Box>
                                                                    );
                                                                }
                                                                return (
                                                                    <Box key={i} sx={{ whiteSpace: "nowrap" }}>
                                                                        {item?.original && <del>{item.original}</del>}{" "}
                                                                        {item?.color ? (
                                                                            <Box component="strong" sx={{ color: item.color }}>
                                                                                {item.actual ?? "—"}
                                                                            </Box>
                                                                        ) : item?.actual ?? "—"}
                                                                    </Box>
                                                                );
                                                            })}
                                                        </TableCell>
                                                    ))}
                                                </> : [0, 1, 2].map(i => {
                                                    const train = times[i];
                                                    if (!train) return <TableCell key={i}>—</TableCell>;
                                                    const status = !terminating && (
                                                        train.arrival === train.departure || train.departure <= time || train.arrival + 6000 <= time
                                                    ) ? "Departs" : "Arrives";
                                                    const seconds = Math.ceil(
                                                        ((status === "Departs" ? train.departure : train.arrival) - time) / 1000
                                                    );
                                                    return (
                                                        <TableCell
                                                            key={i}
                                                            sx={theme => ({
                                                                fontFamily: "monospace",
                                                                whiteSpace: "pre",
                                                                color: status === "Departs" ? "secondary.main" : "primary.main",
                                                                ...theme.applyStyles("dark", {
                                                                    color: status === "Departs" ? "secondary.light" : "primary.light",
                                                                }),
                                                            })}
                                                        >
                                                            <Typography component="div" variant="caption">{status}</Typography>
                                                            <Box sx={{ minWidth: "3.5rem", textAlign: "center" }}>
                                                                {((seconds - 1) % 4 + 4) % 4 >= 2 && regular
                                                                    && (train.departure === last && "Last" || train.departure === first && "First")
                                                                    || (seconds <= 0
                                                                        ? "Now"
                                                                        : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`
                                                                            .padStart(5, "0"))}
                                                            </Box>
                                                        </TableCell>
                                                    );
                                                })}
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            )}
                        </Box>
                    );
                })}
            </Box>
        </Paper>
    );
}
