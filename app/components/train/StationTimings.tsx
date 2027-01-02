import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { Box, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useClock } from "../../hooks/usePolling";
import { useTrainCrowd } from "../../hooks/useTrain";
import CrowdIndicator from "../shared/CrowdIndicator";
import { columns, weekdays } from "../../lib/time";
import {
    buildStationRows, buildStationSchedules, trainGraph, trainLoadMap,
    type RealtimeTimingRow, type TrainAlert, type TrainPattern, type WeeklyTimingRow,
} from "../../lib/train";
import { nodeHref } from "../../lib/transport";
import { StationCaplet } from "../shared/Caplet";
import NodeLink from "../shared/NodeLink";
import NodeTimings from "../shared/NodeTimings";
import StationDrawer from "./StationDrawer";
import StationTiming from "./StationTiming";
import TrainAlerts from "./TrainAlerts";

type Props = {
    station: { codes: string[]; lines: string[]; weekly: WeeklyTimingRow[]; timings: RealtimeTimingRow[]; };
    trips: TrainPattern[];
    alerts: TrainAlert[];
    now: number;
};

export default function StationTimings({ station, trips, alerts, now }: Props) {
    const time = useClock(now), [selection, setWeekly] = useState<boolean>();
    const [selected, setSelected] = useState<{ code: string; trip: number; run: number; departure: number } | null>(null);
    const crowd = useTrainCrowd(station.lines), schedules = useMemo(() => buildStationSchedules(station, time), [station, time]);
    const weekly = selection ?? !schedules.some(({ entries }) => entries.some(row => row.times.length || row.suspended));
    return (
        <>
            <NodeTimings label="Train" weekly={weekly} onChange={setWeekly}>
                <TrainAlerts alerts={alerts} />
                <Stack spacing={1}>
                {schedules.map(({ code, day, entries: daily }) => {
                    const { entries, current, departures, rows, date } = buildStationRows(code, day, daily, station.weekly, weekly, time);
                    const level = crowd[code]?.CrowdLevel ?? "NA";
                    return (
                        <Box key={code} sx={{ py: 2, textAlign: "center" }}>
                            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
                                {(["previous", "next"] as const).map(side => (
                                    <Stack key={side} sx={{
                                        flex: 1, overflowWrap: "anywhere", order: side === "previous" ? -1 : 1,
                                        textAlign: side === "previous" ? "left" : "right",
                                    }}>
                                        {trainGraph.get(code)?.[side].map(id => (
                                            <Link
                                                key={id} component={RouterLink} to={nodeHref("station", trainGraph.get(id)!.name)}
                                                sx={{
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
                                <Stack spacing={0.5} sx={{ alignItems: "center", maxWidth: "40%" }}>
                                    <StationCaplet code={code} />
                                    <CrowdIndicator level={trainLoadMap[level].label} />
                                </Stack>
                            </Stack>
                            {!entries.length ? <Typography>{weekly ? "Schedule unavailable" : "Next train unavailable"}</Typography>
                                : !weekly && entries.every(row => row.suspended) ? (
                                    <Typography sx={{ color: "error.main", fontWeight: 600 }}>No train service</Typography>
                                ) : (
                                <Box sx={{ overflowX: "auto" }}>
                                    <Table aria-label={`Train timings for ${code}`}>
                                        <TableHead>
                                            <TableRow>
                                                <TableCell align="center">Platform</TableCell>
                                                <TableCell sx={{ textAlign: { xs: "center", md: "left" } }}>To</TableCell>
                                                {weekly ? columns.map(key => (
                                                    <TableCell
                                                        key={key} align="center"
                                                        sx={{ whiteSpace: "nowrap", bgcolor: key === current ? "action.selected" : undefined }}
                                                    >
                                                        {key === current && departures.some(pair => pair.some(item => item?.color))
                                                            ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
                                                            : weekdays[key]}
                                                    </TableCell>
                                                )) : ["Next", "2nd", "3rd"].map(label => (
                                                    <TableCell key={label} align="center" scope="col">{label}</TableCell>
                                                ))}
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {entries.map(({
                                                platform, destination, to, via, terminating, hidden, suspended, times, first, last, regular, week,
                                            }, index) => (
                                                <TableRow key={`${platform}-${destination}-${via}-${terminating ?? false}-${index}`}>
                                                    {entries[index - 1]?.platform !== platform && (
                                                        <TableCell rowSpan={rows[index]} align="center">
                                                            <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{platform || "—"}</Typography>
                                                        </TableCell>
                                                    )}
                                                    {!weekly && suspended ? (
                                                        <TableCell colSpan={4} align="center" sx={{ color: "error.main", fontWeight: 600 }}>
                                                            No train service
                                                        </TableCell>
                                                    ) : (
                                                        <>
                                                            <TableCell component="th" scope="row" sx={{ textAlign: { xs: "center", md: "left" } }}>
                                                                {terminating ? (
                                                                    <Box
                                                                        component="span"
                                                                        sx={theme => ({
                                                                            color: "secondary.main",
                                                                            ...theme.applyStyles("dark", { color: "secondary.light" }),
                                                                        })}
                                                                    >
                                                                        Do not board
                                                                    </Box>
                                                                ) : (
                                                                    <>
                                                                        {via && (
                                                                            <Typography component="div" variant="inherit">
                                                                                {destination} via
                                                                            </Typography>
                                                                        )}
                                                                        {to ? (
                                                                            <NodeLink
                                                                                code={to} name={trainGraph.get(to)!.name}
                                                                                label={via ? trainGraph.get(via)!.name : destination}
                                                                                sx={{ justifyContent: { xs: "center", md: "flex-start" } }}
                                                                            />
                                                                        ) : destination}
                                                                    </>
                                                                )}
                                                            </TableCell>
                                                            {weekly ? columns.map(key => (
                                                                <TableCell
                                                                    key={key} align="center"
                                                                    sx={{
                                                                        fontFamily: "monospace",
                                                                        bgcolor: key === current ? "action.selected" : undefined,
                                                                    }}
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
                                                                if (!train) return <TableCell key={i} align="center">—</TableCell>;
                                                                return (
                                                                    <StationTiming
                                                                        key={i} arrival={train.arrival} departure={train.departure}
                                                                        time={time} terminating={terminating} delay={train.delay}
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
                                                        </>
                                                    )}
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                </Box>
                            )}
                        </Box>
                    );
                })}
                </Stack>
            </NodeTimings>
            <StationDrawer selected={selected} trips={trips} time={time} onClose={() => setSelected(null)} />
        </>
    );
}
