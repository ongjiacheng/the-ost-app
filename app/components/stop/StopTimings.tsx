import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import Toggle from "../Toggle";
import { useBusArrival } from "../../hooks/useBusArrival";
import { busOccupancyMap, busTypeMap, formatBusArrival, formatBusTime, getBusDayType } from "../../lib/bus";
import { compareNumeric } from "../../lib/format";

import type { BusArrivalType, StopIndexType } from "../../types";

export type StopTimingsProps = {
    stop: Pick<StopIndexType, "code" | "schedules">;
    now: number;
    services: BusArrivalType["Services"] | undefined;
    onRefresh: (arrival: Pick<BusArrivalType, "BusStopCode" | "Services">) => void;
};

const columns = ["WD", "SAT", "SUN"] as const;

export default function StopTimings({ stop, now, services, onRefresh }: StopTimingsProps) {
    const { code } = stop, ref = useRef<HTMLDivElement>(null), { palette } = useTheme();
    const [selection, setWeekly] = useState<boolean>(), [time, setTime] = useState(now);
    const available = services?.some(service =>
        [service.NextBus, service.NextBus2, service.NextBus3].some(bus => Number.isFinite(Date.parse(bus?.EstimatedArrival)))
    );
    const weekly = selection ?? (services !== undefined && !available), current = getBusDayType(time);

    useEffect(() => { const timer = setInterval(() => setTime(Date.now()), 1000); return () => clearInterval(timer); }, []);
    useBusArrival(code, Math.floor((time - now) / 20_000), onRefresh);
    useEffect(() => {
        if (!services || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        ref.current?.animate([{ borderColor: palette.secondary.light, offset: 0 }], 1000);
    }, [services, palette.secondary.light]);

    const schedules = weekly
        ? Object.entries(stop.schedules ?? {}).map(([service, rows]) => [
            service,
            rows.filter((row, i) => !row.hidden && (
                row.destination !== code || i !== rows.findLastIndex(item => item.origin === row.origin && item.destination === code)
            )),
        ] as const).filter(([, rows]) => rows.length).sort(([a], [b]) => compareNumeric(a, b)) : [];

    return (
        <Paper
            ref={ref} component="section" aria-label="Bus schedules"
            sx={{ border: 1, borderColor: "transparent", maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}
        >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                <Toggle
                    ariaLabel="Bus schedules" value={weekly} onChange={setWeekly}
                    options={[{ value: false, label: "Next" }, { value: true, label: "First / Last" }]}
                    sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                />
                <Typography>Bus</Typography>
            </Stack>
            <Box
                key={String(weekly)} tabIndex={0}
                sx={{
                    px: 1, overflow: "auto", outline: "2px solid transparent", outlineOffset: -2,
                    "&:focus-visible": { outlineColor: "primary.main" },
                }}
            >
                {weekly ? !schedules.length ? <Typography role="status" sx={{ py: 1 }}>Schedule Unavailable</Typography> : (
                    <Table size="small" aria-label="First and last bus timings" sx={{ "& .MuiTableCell-root": { textAlign: "center", px: 1 } }}>
                        <TableHead>
                            <TableRow>
                                <TableCell>Service</TableCell>
                                {columns.map(key => (
                                    <TableCell key={key} sx={{ bgcolor: key === current ? "action.selected" : undefined }}>
                                        {{ WD: "Mon–Fri", SAT: "Sat", SUN: "Sun / PH" }[key]}
                                    </TableCell>
                                ))}
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {schedules.map(([service, rows]) => rows.map((row, index) => (
                                <TableRow key={`${service}-${index}`}>
                                    <TableCell component="th" scope="row">
                                        <Link
                                            component={RouterLink} variant="h6" underline="hover"
                                            to={`/bus/${service}?stop=${code}&visit=${stop.schedules![service].indexOf(row) + 1}`}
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
                                            {(["First", "Last"] as const).map(label => (
                                                <Box key={label}>{formatBusTime(row[`${key}_${label}Bus`])}</Box>
                                            ))}
                                        </TableCell>
                                    ))}
                                </TableRow>
                            )))}
                        </TableBody>
                    </Table>
                ) : !services ? null : !available ? <Typography role="status" sx={{ py: 1 }}>Next Bus Unavailable</Typography> : (
                    <Table size="small" aria-label="Bus arrivals" sx={{ "& .MuiTableCell-root": { textAlign: "center", verticalAlign: "middle" } }}>
                        <TableHead><TableRow><TableCell>Service</TableCell><TableCell colSpan={3}>Next</TableCell></TableRow></TableHead>
                        <TableBody>
                            {services.flatMap(service => {
                                const rows = stop.schedules?.[service.ServiceNo] ?? [];
                                const arrivals = [service.NextBus, service.NextBus2, service.NextBus3]
                                    .filter(bus => Number.isFinite(Date.parse(bus?.EstimatedArrival)))
                                    .map(bus => {
                                        const visits = [...rows.entries()].filter(([, row]) =>
                                            row.origin === bus.OriginCode && row.destination === bus.DestinationCode
                                        );
                                        const match = rows.length === 1 ? [0, rows[0]] as const : visits.length === 1 ? visits[0]
                                            : visits.slice(0, -1).some(([, row]) => row.hidden) ? undefined : visits[Number(bus.VisitNumber) - 1];
                                        return { bus, schedule: match?.[1], visit: (match?.[0] ?? 0) + 1 };
                                    });
                                if (!arrivals.length || arrivals.some(item => !item.schedule?.label)) {
                                    return [{ service, label: undefined, arrivals }];
                                }
                                return rows.flatMap(row => {
                                    const group = arrivals.filter(item => item.schedule === row);
                                    return group.length ? [{ service, label: row.label, arrivals: group }] : [];
                                });
                            }).map(({ service, label, arrivals }) => (
                                <TableRow key={`${service.ServiceNo}-${label ?? ""}`}>
                                    <TableCell component="th" scope="row" sx={{ px: 1, py: 0.5 }}>
                                        <Link
                                            component={RouterLink} variant="h6" underline="hover"
                                            to={`/bus/${service.ServiceNo}?stop=${code}&visit=${arrivals[0]?.visit ?? 1}`}
                                        >
                                            {service.ServiceNo}
                                        </Link>
                                        {label && <Typography component="div" variant="caption">{label}</Typography>}
                                    </TableCell>
                                    {arrivals.map(({ bus, schedule }, i) => {
                                        const load = busOccupancyMap[bus?.Load];
                                        const description = `${busTypeMap[bus?.Type] ?? "Bus"} · `
                                            + `${load ? `${load.label} Occupancy` : "Occupancy Unavailable"}`;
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
                                                            size="small" title={description} aria-label={description} color={load?.color ?? "default"}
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
            </Box>
        </Paper>
    );
}
