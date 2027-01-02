import { Box, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useStopTimings } from "../../../hooks/beta/useBus";
import BusArrivalDisplay from "./BusArrival";
import { columns, weekdays } from "../../../lib/time";
import { serviceHref } from "../../../lib/transport";
import NodeTimings from "../node/NodeTimings";
import { BusCaplet } from "../shared/Caplet";
import type { BusArrival, StopIndex } from "../../../lib/bus/types";

type Props = {
    stop: Pick<StopIndex, "code" | "schedules">;
    now: number;
    services: BusArrival["Services"] | undefined;
};

export default function StopTimings({ stop, now, services }: Props) {
    const { code } = stop, { time, rows, available, weekly, current, schedules, setWeekly } = useStopTimings(stop, now, services);
    return (
        <NodeTimings label="Bus" weekly={weekly} onChange={setWeekly} refresh={services}>
            {weekly ? !schedules.length ? <Typography role="status" sx={{ py: 1 }}>Schedule unavailable</Typography> : (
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
                                    <Box sx={{ fontSize: "1.25rem" }}>
                                        <BusCaplet
                                            code={service} operator={services?.find(item => item.ServiceNo === service)?.Operator}
                                            to={serviceHref({ mode: "bus", code: service }, code, stop.schedules![service].indexOf(row) + 1)}
                                        />
                                    </Box>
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
            ) : !rows ? <Typography role="status" sx={{ py: 1 }}>Loading arrivals…</Typography>
                : !available ? <Typography role="status" sx={{ py: 1 }}>Live arrivals unavailable</Typography> : (
                <Table
                    size="small" aria-label="Bus arrivals"
                    sx={{ "& .MuiTableCell-root": { textAlign: "center", verticalAlign: "middle" } }}
                >
                    <TableHead><TableRow>
                        <TableCell>Service</TableCell>
                        {["Next", "2nd", "3rd"].map(label => <TableCell key={label}>{label}</TableCell>)}
                    </TableRow></TableHead>
                    <TableBody>
                        {rows.map(({ service, label, arrivals }) => (
                            <TableRow key={`${service.ServiceNo}-${label ?? ""}`}>
                                <TableCell component="th" scope="row" sx={{ px: 1, py: 0.5 }}>
                                    <Box sx={{ fontSize: "1.25rem" }}>
                                        <BusCaplet
                                            code={service.ServiceNo} operator={service.Operator}
                                            to={serviceHref({ mode: "bus", code: service.ServiceNo }, code, arrivals[0]?.visit ?? 1)}
                                        />
                                    </Box>
                                    {label && <Typography component="div" variant="caption">{label}</Typography>}
                                </TableCell>
                                {arrivals.map(({ bus, schedule }, index) => (
                                    <TableCell key={index} sx={{ p: 0.5 }}>
                                        <BusArrivalDisplay bus={bus} time={time} index={index} count={arrivals.length} schedule={schedule} compact />
                                    </TableCell>
                                ))}
                                {Array.from({ length: 3 - arrivals.length }, (_, i) => <TableCell key={`empty-${i}`}>—</TableCell>)}
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </NodeTimings>
    );
}
