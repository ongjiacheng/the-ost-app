import { useState } from "react";
import { Link as RouterLink } from "react-router";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { Box, Chip, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useClock } from "../../hooks/useClock";
import { useTrainCrowd } from "../../hooks/useTrainCrowd";
import { columns, getSgtMidnight, weekdays } from "../../lib/time";
import { trainGraph, trainLoadMap } from "../../lib/train/catalog";
import { buildStationRows, type DailyTimingRow, type WeeklyTimingRow } from "../../lib/train/timings";
import { nodeHref } from "../../lib/transport";
import PlatformCaplet from "../caplet/PlatformCaplet";
import StationCaplet from "../caplet/StationCaplet";
import NodeLink from "../node/NodeLink";
import NodeTimings from "../node/NodeTimings";
import StationDrawer from "./StationDrawer";
import StationTiming from "./StationTiming";
import type { TrainPattern } from "../../lib/train/types";

type Props = {
    station: { codes: string[]; lines: string[]; weekly: WeeklyTimingRow[]; timings: DailyTimingRow[]; };
    trips: TrainPattern[];
    now: number;
};

export default function StationTimings({ station, trips, now }: Props) {
    const time = useClock(now), [selection, setWeekly] = useState<boolean>();
    const [selected, setSelected] = useState<{ code: string; trip: number; run: number; departure: number } | null>(null);
    const crowd = useTrainCrowd(station.lines), midnight = getSgtMidnight(time / 1000) * 1000;
    const schedules = station.codes.map(code => {
        const timings = station.timings.filter(row => row.code === code);
        const day = timings.find(row => row.day < midnight && row.last + 6000 > time)?.day ?? midnight;
        const entries = timings.filter(row => row.day === day).map(row => ({
            week: undefined as WeeklyTimingRow | undefined, ...row,
            times: row.trains.filter(train => train.departure + 6000 > time && train.arrival <= time + 5_999_000),
        }));
        return { code, day, entries };
    });
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length));

    return (
        <>
            <NodeTimings label="Train" weekly={weekly} onChange={setWeekly}>
                {schedules.map(({ code, day, entries: daily }) => {
                    const { entries, current, departures, rows, date } = buildStationRows(code, day, daily, station.weekly, weekly, time);
                    const level = crowd[code]?.CrowdLevel ?? "NA";
                    return (
                        <Box key={code} sx={{ py: 1, textAlign: "center" }}>
                            <Stack direction="row" sx={{ alignItems: "center", gap: 1, mb: 1 }}>
                                {(["previous", "next"] as const).map(side => (
                                    <Stack key={side} sx={{
                                        flex: 1, overflowWrap: "anywhere", order: side === "previous" ? -1 : 1,
                                        textAlign: side === "previous" ? "left" : "right",
                                    }}>
                                        {trainGraph.get(code)?.[side].map(id => (
                                            <Link
                                                key={id} component={RouterLink} to={nodeHref("station", trainGraph.get(id)!.name)}
                                                underline="hover" sx={{
                                                    display: "flex", alignItems: "center",
                                                    flexDirection: side === "previous" ? "row" : "row-reverse", gap: 0.5,
                                                }}
                                            >
                                                {side === "previous" ? <ArrowBackIcon fontSize="small" /> : <ArrowForwardIcon fontSize="small" />}
                                                <Stack component="span" sx={{ alignItems: side === "next" ? "flex-end" : "flex-start" }}>
                                                    <StationCaplet code={id} />
                                                    <Typography component="span" variant="caption">{trainGraph.get(id)!.name}</Typography>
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
                                                            : weekdays[key]}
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
                                                        {terminating ? (
                                                            <Box
                                                                component="span"
                                                                sx={theme => ({
                                                                    color: "secondary.main",
                                                                    ...theme.applyStyles("dark", { color: "secondary.light" }),
                                                                })}
                                                            >
                                                                Do Not Board
                                                            </Box>
                                                        ) : (
                                                            <>
                                                                {via && <Typography component="div" variant="inherit">{destination} via</Typography>}
                                                                {to ? (
                                                                    <NodeLink
                                                                        code={to} name={trainGraph.get(to)!.name} center
                                                                        label={via ? trainGraph.get(via)!.name : destination}
                                                                    />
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
                                                                <Box key={i}>
                                                                    {(item && week?.[key]?.[i].replace(/^(..)(..)$/, "$1:$2")) ?? "—"}
                                                                </Box>
                                                            ) : (
                                                                <Box key={i} sx={{ whiteSpace: "nowrap" }}>
                                                                    {item?.original && <del>{item.original}</del>}{" "}
                                                                    {item?.color ? (
                                                                        <Box component="strong" sx={{ color: item.color }}>
                                                                            {item.actual ?? "—"}
                                                                        </Box>
                                                                    ) : item?.actual ?? "—"}
                                                                </Box>
                                                            ))}
                                                        </TableCell>
                                                    )) : [0, 1, 2].map(i => {
                                                        const train = times[i];
                                                        if (!train) return <TableCell key={i}>—</TableCell>;
                                                        return (
                                                            <StationTiming
                                                                key={i} arrival={train.arrival} departure={train.departure}
                                                                time={time} terminating={terminating}
                                                                badge={!terminating && !hidden && (
                                                                    train.departure === last && "Last"
                                                                    || regular && train.departure === first && "First"
                                                                )}
                                                                onClick={() => trips[train.trip]?.runs[train.run] && setSelected({
                                                                    code, trip: train.trip, run: train.run, departure: train.departure,
                                                                })}
                                                            />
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
            </NodeTimings>
            <StationDrawer selected={selected} trips={trips} time={time} onClose={() => setSelected(null)} />
        </>
    );
}
