import { useMemo, useState } from "react";
import { Box, Link, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useClock } from "../../hooks/usePolling";
import BusArrivalDisplay from "./BusArrival";
import { columns, getDayType, weekdays } from "../../lib/time";
import { serviceHref } from "../../lib/transport";
import NodeTimings from "../shared/NodeTimings";
import { Link as RouterLink } from "react-router";
import { buildStopTimings, type BusArrival, type StopIndex } from "../../lib/bus";

type Props = {
    stop: Pick<StopIndex, "code" | "schedules">;
    now: number;
    services: BusArrival["Services"] | undefined;
};

export default function StopTimings({ stop, now, services }: Props) {
    const { code } = stop, [selection, setWeekly] = useState<boolean>(), time = useClock(now);
    const { rows, available, weekly, schedules } = useMemo(() => buildStopTimings(stop, services, selection), [stop, services, selection]);
    const current = getDayType(time, 3);
    return (
        <NodeTimings label="Bus" weekly={weekly} onChange={setWeekly} refresh={services}>
            {weekly ? !schedules.length ? <Typography role="status" sx={{ py: 1 }}>Schedule unavailable</Typography> : (
                <Table aria-label="First and last bus timings">
                    <TableHead>
                        <TableRow>
                            <TableCell align="center">Service</TableCell>
                            {columns.map(key => (
                                <TableCell key={key} align="center" sx={{ bgcolor: key === current ? "action.selected" : undefined }}>
                                    {weekdays[key]}
                                </TableCell>
                            ))}
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {schedules.map(([service, rows]) => rows.map((row, index) => (
                            <TableRow key={`${service}-${index}`}>
                                <TableCell component="th" scope="row" align="center">
                                    <Link
                                        component={RouterLink} variant="h5"
                                        to={serviceHref({ mode: "bus", code: service }, code, stop.schedules![service].indexOf(row) + 1)}
                                    >
                                        {service}
                                    </Link>
                                    {row.label && <Typography component="div" variant="caption">{row.label}</Typography>}
                                </TableCell>
                                {columns.map(key => (
                                    <TableCell
                                        key={key} align="center"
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
            ) : !rows ? <Typography role="status" sx={{ py: 1 }}>Loading arrivals…</Typography>
                : !available ? <Typography role="status" sx={{ py: 1 }}>Live arrivals unavailable</Typography> : (
                <Table aria-label="Bus arrivals">
                    <TableHead><TableRow>
                        <TableCell align="center">Service</TableCell>
                        {["Next", "2nd", "3rd"].map(label => <TableCell key={label} align="center">{label}</TableCell>)}
                    </TableRow></TableHead>
                    <TableBody>
                        {rows.map(({ service, label, arrivals }) => (
                            <TableRow key={`${service.ServiceNo}-${label ?? ""}`}>
                                <TableCell component="th" scope="row" align="center">
                                    <Link
                                        component={RouterLink} variant="h5"
                                        to={serviceHref({ mode: "bus", code: service.ServiceNo }, code, arrivals[0]?.visit ?? 1)}
                                    >
                                        {service.ServiceNo}
                                    </Link>
                                    {label && <Typography component="div" variant="caption">{label}</Typography>}
                                </TableCell>
                                {arrivals.map(({ bus, schedule }, index) => (
                                    <TableCell key={index} align="center">
                                        <BusArrivalDisplay bus={bus} time={time} index={index} count={arrivals.length} schedule={schedule} compact />
                                    </TableCell>
                                ))}
                                {Array.from({ length: 3 - arrivals.length }, (_, i) => <TableCell key={`empty-${i}`} align="center">—</TableCell>)}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </NodeTimings>
    );
}
