import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import SyncIcon from "@mui/icons-material/Sync";
import {
    Box, Chip, Collapse, Container, Grid, IconButton, Link,
    Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography,
} from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useBusArrivals } from "../../hooks/useBusArrivals";
import { useClock } from "../../hooks/useClock";
import { busLoadMap, busTypeMap, groupBusServices } from "../../lib/bus/catalog";
import { busPredictions, formatBusArrival } from "../../lib/bus/timings";
import { columns, weekdays } from "../../lib/time";
import { nodeHref, serviceHref } from "../../lib/transport";
import PlaybackTable, { PlaybackRow } from "../video/PlaybackTable";
import ExitCaplet from "../caplet/ExitCaplet";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import type { BusArrival, BusCall, BusStop } from "../../lib/bus/types";
import type { PlaybackStatus } from "../../lib/video";

type Props = {
    target?: number;
    route: BusCall[];
    onPlay: (start: number) => void;
    statuses: PlaybackStatus[];
};

export default function BusCalls({ route, onPlay, statuses, target }: Props) {
    return (
        <PlaybackTable calls={route} statuses={statuses} target={target} header={<>
            <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
            <TableCell align="center">km</TableCell>
            <TableCell align="center">Code</TableCell>
            <TableCell align="left" colSpan={2}>Name</TableCell>
            <TableCell align="left">Station</TableCell>
            <TableCell />
        </>}>
            {(stop, i, status, active) => (
                <BusCallRow
                    key={`${stop.ServiceNo}${stop.ServiceSuffix}-${stop.Direction}-${stop.StopSequence}`}
                    stop={stop} previous={route[i - 1]} status={status} active={active} play={() => onPlay(stop.time ?? 0)}
                />
            )}
        </PlaybackTable>
    );
}

function BusCallRow({ stop, previous, status, active, play }: {
    stop: BusCall; previous?: BusCall; status: PlaybackStatus; active: boolean; play: () => void;
}) {
    const [open, setOpen] = useState(false), ref = useRef<HTMLDivElement>(null), { palette } = useTheme();
    const arrival = useBusArrivals(stop.code, `${stop.ServiceNo}${stop.ServiceSuffix}`, open);
    const loading = open && arrival === undefined;

    useEffect(() => {
        if (!arrival || loading || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        ref.current?.animate([{ borderColor: palette.secondary.light }, { borderColor: palette.primary.main }], 1000);
    }, [arrival, loading, palette.secondary.light, palette.primary.main]);

    return (
        <>
            {(!previous || previous.RoadName !== stop.RoadName) && (
                <TableRow><TableCell align="center" colSpan={8}><Typography>{stop.RoadName}</Typography></TableCell></TableRow>
            )}
            <PlaybackRow active={active} status={status} play={play}>
                <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{stop.StopSequence}</TableCell>
                <TableCell align="center">{stop.Distance.toFixed(1)}</TableCell>
                <TableCell align="center"><StopCaplet code={stop.code} to={nodeHref("stop", stop.code)} /></TableCell>
                <TableCell align="left" colSpan={2}>
                    <Link component={RouterLink} to={nodeHref("stop", stop.code)} underline="hover">{stop.name}</Link>
                </TableCell>
                <TableCell align="left">
                    {stop.StnCode?.map((codes, i, list) => (
                        <Box key={i}>
                            <Link
                                component={RouterLink} to={nodeHref("station", stop.StnName[i])} variant="body2" underline="hover"
                                sx={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
                            >
                                <StationCaplet code={codes} />
                            </Link>
                            {i < list.length - 1 && "\n"}
                        </Box>
                    ))}
                </TableCell>
                <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                    <IconButton
                        aria-label="Expand Dropdown" aria-expanded={open} size="small"
                        onClick={() => setOpen(prev => !prev)}
                    >
                        {loading ? <SyncIcon /> : open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                    </IconButton>
                </TableCell>
            </PlaybackRow>
            <TableRow>
                <TableCell colSpan={8} sx={{ p: 0, borderBottom: 0 }}>
                    <Collapse in={open && !loading}>
                        <Container ref={ref} maxWidth={false} sx={{ border: 1, borderColor: "primary.main", p: 0, textAlign: "center" }}>
                            <Grid container>
                                <Grid size={{ xs: 6, md: 3 }}><ArrivalPanel stop={stop} arrival={arrival ?? null} open={open} /></Grid>
                                <Grid size={{ xs: 6, md: 3 }}><BusFirstLast stop={stop} /></Grid>
                                <Grid size={{ xs: 12, md: 6 }}><BusAltRoutes stop={stop} /></Grid>
                            </Grid>
                        </Container>
                    </Collapse>
                </TableCell>
            </TableRow>
        </>
    );
}

function BusAltRoutes({ stop }: { stop: BusStop }) {
    const services = groupBusServices(stop.AltSvcNo.map((number, i) => `${number}${stop.AltSvcSuffix[i]}`));
    return (
        <Stack direction="row">
            {services.length > 0 && (
                <Box sx={{ flex: 1, minWidth: 0, p: 1, textAlign: "center" }}>
                    <Typography sx={{ mb: 1 }}>Other Services</Typography>
                    {services.map(group => (
                        <Typography
                            component="span" variant="inherit" key={group[0]}
                            sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}
                        >
                            {group.map((code, i) => (
                                <Link key={code} component={RouterLink} to={serviceHref({ mode: "bus", code })} underline="hover">
                                    {i ? code.replace(/^\d+/, "/") : code}
                                </Link>
                            ))}
                        </Typography>
                    ))}
                </Box>
            )}
            {stop.StnCode.length > 0 && (
                <Box sx={{ flex: 1, minWidth: 0, p: 1, textAlign: "center" }}>
                    <Typography sx={{ mb: 1 }}>Nearby Stations</Typography>
                    {stop.StnCode.map((codes, i, list) => (
                        <Box key={i}>
                            <Link
                                component={RouterLink} to={nodeHref("station", stop.StnName[i])} variant="body2" underline="hover"
                                sx={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 0.5 }}
                            >
                                <StationCaplet code={codes} />{`${stop.StnName[i]} Exit`}<ExitCaplet exit={stop.StnExit[i]} />
                            </Link>
                            {i < list.length - 1 && "\n"}
                        </Box>
                    ))}
                </Box>
            )}
        </Stack>
    );
}

function BusFirstLast({ stop }: { stop: BusStop }) {
    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            <Typography>First / Last Bus</Typography>
            <Table size="small" aria-label="First and last bus timings">
                <TableHead>
                    <TableRow>
                        <TableCell>Day</TableCell>
                        {columns.map(key => <TableCell key={key} align="center" scope="col">{weekdays[key]}</TableCell>)}
                    </TableRow>
                </TableHead>
                <TableBody>
                    {(["First", "Last"] as const).map(label => (
                        <TableRow key={label}>
                            <TableCell component="th" scope="row">{label}</TableCell>
                            {columns.map(key => <TableCell key={key} align="center">{stop[`${key}_${label}Bus`]}</TableCell>)}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Box>
    );
}

function ArrivalPanel({ stop, arrival, open }: { stop: BusStop; arrival: BusArrival | null; open: boolean }) {
    const now = useClock(undefined, open);
    const service = arrival?.Services[0];
    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            {service ? (
                <>
                    <Typography sx={{ mb: 1 }}>Next Bus</Typography>
                    <Stack direction="row" sx={{ justifyContent: "space-evenly", gap: 1 }}>
                        {busPredictions(service)
                            .filter(timing => Number.isFinite(Date.parse(timing?.EstimatedArrival)))
                            .map((timing, i, buses) => {
                                const load = busLoadMap[timing.Load];
                                return (
                                    <Stack key={i} sx={{ flex: 1, alignItems: "center", gap: 0.5 }}>
                                        <Typography sx={{ fontFamily: "monospace", whiteSpace: "pre", minWidth: "3.5rem", textAlign: "center" }}>
                                            {formatBusArrival(Date.parse(timing.EstimatedArrival), now, i, buses.length, stop)}
                                        </Typography>
                                        {(timing.Type || load) && (
                                            <Chip
                                                label={busTypeMap[timing.Type] ?? (timing.Type || "Bus")} sx={{ width: "4rem", flexShrink: 0 }}
                                                size="small" color={load?.color ?? "default"}
                                            />
                                        )}
                                    </Stack>
                                );
                            })}
                    </Stack>
                </>
            ) : <Typography>Arrivals Unavailable</Typography>}
        </Box>
    );
}
