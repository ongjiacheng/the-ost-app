import { PageLink as RouterLink } from "../shared/PageLink";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { Box, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useStationTimings } from "../../../hooks/beta/useTrain";
import CrowdIndicator from "../shared/CrowdIndicator";
import { columns, weekdays } from "../../../lib/time";
import { trainGraph, trainLoadMap } from "../../../lib/train/catalog";
import { buildStationRows, type DailyTimingRow, type WeeklyTimingRow } from "../../../lib/train/timings";
import { nodeHref } from "../../../lib/transport";
import { StationCaplet } from "../shared/Caplet";
import NodeLink from "../node/NodeLink";
import NodeTimings from "../node/NodeTimings";
import StationDrawer from "./StationDrawer";
import StationTiming from "./StationTiming";
import type { TrainPattern } from "../../../lib/train/types";

type Props = {
    station: { codes: string[]; lines: string[]; weekly: WeeklyTimingRow[]; timings: DailyTimingRow[]; };
    trips: TrainPattern[];
    now: number;
};

export default function StationTimings({ station, trips, now }: Props) {
    const { time, selected, setSelected, crowd, schedules, weekly, setWeekly } = useStationTimings(station, now);
    return (
        <>
            <NodeTimings label="Train" weekly={weekly} onChange={setWeekly}>
                {schedules.map(({ code, day, entries: daily }) => {
                    const { entries, current, departures, rows, date } = buildStationRows(code, day, daily, station.weekly, weekly, time);
                    const level = crowd[code]?.CrowdLevel ?? "NA";
                    return (
                        <Box key={code} sx={{ py: 2, textAlign: "center", "& + &": { borderTop: 1, borderColor: "divider", mt: 1 } }}>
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
                                    direction="column"
                                    sx={{ alignItems: "center", maxWidth: "40%", gap: 0.5 }}
                                >
                                    <StationCaplet code={code} />
                                    <CrowdIndicator level={trainLoadMap[level].label} />
                                </Stack>
                            </Stack>
                            {!entries.length ? <Typography>{weekly ? "Schedule unavailable" : "Next train unavailable"}</Typography> : (
                                <Box sx={{ overflowX: "auto" }}>
                                    <Table
                                        size="small" aria-label={`Train timings for ${code}`}
                                        sx={{
                                            "& .MuiTableCell-root": { textAlign: "center" },
                                            "& .MuiTableCell-alignLeft": { textAlign: { xs: "center", md: "left" } },
                                        }}
                                    >
                                        <TableHead>
                                            <TableRow>
                                                <TableCell>Platform</TableCell>
                                                <TableCell align="left">To</TableCell>
                                                {weekly ? columns.map(key => (
                                                    <TableCell
                                                        key={key}
                                                        sx={{ whiteSpace: "nowrap", bgcolor: key === current ? "action.selected" : undefined }}
                                                    >
                                                        {key === current && departures.some(pair => pair.some(item => item?.color))
                                                            ? date.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" })
                                                            : weekdays[key]}
                                                    </TableCell>
                                                )) : ["Next", "2nd", "3rd"].map(label => (
                                                    <TableCell key={label} scope="col">{label}</TableCell>
                                                ))}
                                            </TableRow>
                                        </TableHead>
                                        <TableBody>
                                            {entries.map(({
                                                platform, destination, to, via, terminating, hidden, times, first, last, regular, week,
                                            }, index) => (
                                                <TableRow key={`${platform}-${destination}-${via}-${terminating ?? false}-${index}`}>
                                                    {entries[index - 1]?.platform !== platform && (
                                                        <TableCell rowSpan={rows[index]} sx={{ verticalAlign: "middle" }}>
                                                            <Typography sx={{ fontSize: "1.1rem", fontWeight: 600 }}>{platform || "—"}</Typography>
                                                        </TableCell>
                                                    )}
                                                    <TableCell component="th" scope="row" align="left">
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
                                                                {via && <Typography component="div" variant="inherit">{destination} via</Typography>}
                                                                {to ? (
                                                                    <NodeLink
                                                                        code={to} name={trainGraph.get(to)!.name}
                                                                        label={via ? trainGraph.get(via)!.name : destination}
                                                                        center="mobile"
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
