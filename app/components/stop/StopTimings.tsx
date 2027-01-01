import { useMemo, useState } from "react";
import { Link as RouterLink } from "react-router";
import { Box, Chip, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useClock } from "../../hooks/useClock";
import { busLoadMap, busTypeMap } from "../../lib/bus/catalog";
import { buildStopRows, buildStopSchedule, formatBusArrival } from "../../lib/bus/timings";
import { columns, getDayType, weekdays } from "../../lib/time";
import { serviceHref } from "../../lib/transport";
import NodeTimings from "../node/NodeTimings";
import type { BusArrival, StopIndex } from "../../lib/bus/types";

type Props = {
    stop: Pick<StopIndex, "code" | "schedules">;
    now: number;
    services: BusArrival["Services"] | undefined;
};

export default function StopTimings({ stop, now, services }: Props) {
    const { code } = stop, [selection, setWeekly] = useState<boolean>(), time = useClock(now);
    const rows = useMemo(() => services && buildStopRows(services, stop.schedules), [services, stop]);
    const available = rows?.some(row => row.arrivals.length);
    const weekly = selection ?? (services !== undefined && !available), current = getDayType(time, 3);

    const schedules = useMemo(() => weekly ? buildStopSchedule(stop) : [], [weekly, stop]);
    return (
        <NodeTimings label="Bus" weekly={weekly} onChange={setWeekly} refresh={services}>
            {weekly ? !schedules.length ? <Typography role="status" sx={{ py: 1 }}>Schedule Unavailable</Typography> : (
                <Table size="small" aria-label="First and last bus timings" sx={{ "& .MuiTableCell-root": { textAlign: "center", px: 1 } }}>
                    <TableHead>
                        <TableRow>
                            <TableCell>Service</TableCell>
                            {columns.map(key => (
                                <TableCell key={key} sx={{ bgcolor: key === current ? "action.selected" : undefined }}>
                                    {weekdays[key]}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {schedules.map(([service, rows]) => rows.map((row, index) => (
                            <TableRow key={`${service}-${index}`}>
                                <TableCell component="th" scope="row">
                                    <Link
                                        component={RouterLink} variant="h5" underline="hover"
                                        to={serviceHref({ mode: "bus", code: service }, code, stop.schedules![service].indexOf(row) + 1)}
                                    >
                                        {service}
                                    </Link>
                                    {row.label && <Typography component="div" variant="caption">{row.label}</Typography>}
                                </TableCell>
                                {columns.map(key => (
                                    <TableCell
                                        key={key}
                                        sx={{ fontFamily: "monospace", bgcolor: key === current ? "action.selected" : undefined }}
                                    >
                                        {(["First", "Last"] as const).map(label => {
                                            const clock = row[`${key}_${label}Bus`]?.replace(":", "") ?? "";
                                            return <Box key={label}>{/^\d{4}$/.test(clock) ? `${clock.slice(0, 2)}:${clock.slice(2)}` : "—"}</Box>;
                                        })}
                                    </TableCell>
                                ))}
                            </TableRow>
                        )))}
                    </TableBody>
                </Table>
            ) : !rows ? null : !available ? <Typography role="status" sx={{ py: 1 }}>Next Bus Unavailable</Typography> : (
                <Table
                    size="small" aria-label="Bus arrivals"
                    sx={{ "& .MuiTableCell-root": { textAlign: "center", verticalAlign: "middle" } }}
                >
                    <TableHead><TableRow><TableCell>Service</TableCell><TableCell colSpan={3}>Next</TableCell></TableRow></TableHead>
                    <TableBody>
                        {rows.map(({ service, label, arrivals }) => (
                            <TableRow key={`${service.ServiceNo}-${label ?? ""}`}>
                                <TableCell component="th" scope="row" sx={{ px: 1, py: 0.5 }}>
                                    <Link
                                        component={RouterLink} variant="h5" underline="hover"
                                        to={serviceHref({ mode: "bus", code: service.ServiceNo }, code, arrivals[0]?.visit ?? 1)}
                                    >
                                        {service.ServiceNo}
                                    </Link>
                                    {label && <Typography component="div" variant="caption">{label}</Typography>}
                                </TableCell>
                                {arrivals.map(({ bus, schedule }, i) => {
                                    const load = busLoadMap[bus?.Load];
                                    return (
                                        <TableCell key={i} sx={{ p: 0.5 }}>
                                            <Stack
                                                direction={{ xs: "column", sm: "row" }}
                                                sx={{ alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 0.5 }}
                                            >
                                                <Typography
                                                    sx={{ fontFamily: "monospace", whiteSpace: "pre", minWidth: "3.5rem", textAlign: "center" }}
                                                >
                                                    {formatBusArrival(Date.parse(bus.EstimatedArrival), time, i, arrivals.length, schedule)}
                                                </Typography>
                                                {(bus.Type || load) && (
                                                    <Chip
                                                        label={busTypeMap[bus.Type] ?? (bus.Type || "Bus")} sx={{ width: "4rem", flexShrink: 0 }}
                                                        size="small" color={load?.color ?? "default"}
                                                    />
                                                )}
                                            </Stack>
                                        </TableCell>
                                    );
                                })}
                                {Array.from({ length: 3 - arrivals.length }, (_, i) => <TableCell key={`empty-${i}`}>—</TableCell>)}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </NodeTimings>
    );
}
