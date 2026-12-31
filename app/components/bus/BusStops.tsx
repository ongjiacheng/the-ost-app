import { useEffect, useRef, useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";
import SyncIcon from "@mui/icons-material/Sync";

import ExitCaplet from "../caplet/ExitCaplet";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import { busLoadMap, busTypeMap, formatBusArrival, groupBusServices } from "../../lib/bus";
import { slugifyStation } from "../../lib/format";

import type { BusArrivalType, BusStopType, StatusType, TimecodeType } from "../../types";

export type BusStopsProps = {
    target?: BusStopType;
    route: BusStopType[];
    timecodes: Partial<Record<number, TimecodeType[]>>;
    onPlay: (direction: number, start: number) => void;
    statuses: StatusType[];
};

export default function BusStops({ route, timecodes, onPlay, statuses, target }: BusStopsProps) {
    const container = useRef<HTMLDivElement>(null), active = useRef<HTMLTableRowElement>(null);
    const playing = statuses.findIndex(status => status === "current" || status === "next");
    const index = playing < 0
        ? route.findIndex(stop => stop.BusStopCode === target?.BusStopCode
            && stop.Direction === target.Direction && stop.StopSequence === target.StopSequence)
        : playing;

    useEffect(() => {
        if (!container.current) return;
        container.current.scrollTop = active.current
            ? container.current.scrollTop + active.current.getBoundingClientRect().top - container.current.getBoundingClientRect().top : 0;
    }, [index, route]);

    return (
        <TableContainer
            component={Paper} ref={container} tabIndex={0} role="region"
            sx={{ maxHeight: "80dvh", scrollBehavior: "smooth", bgcolor: "action.hover" }}
        >
            <Table>
                <TableHead>
                    <TableRow>
                        <TableCell />
                        <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
                        <TableCell align="center">km</TableCell>
                        <TableCell align="center">Code</TableCell>
                        <TableCell align="left" colSpan={2}>Name</TableCell>
                        <TableCell align="left">Station</TableCell>
                        <TableCell />
                    </TableRow>
                </TableHead>
                <TableBody>
                    {route.map((stop, i) => (
                        <BusSequence
                            key={`${stop.ServiceNo}${stop.ServiceSuffix}-${stop.Direction}-${stop.StopSequence}`}
                            stop={stop} previous={route[i - 1]} status={statuses[i] ?? "later"} row={i === index ? active : undefined}
                            play={() => onPlay(stop.Direction,
                                timecodes[stop.Direction]?.find(item => item.code === stop.BusStopCode)?.time?.[
                                    route.slice(0, i + 1).filter(item => item.BusStopCode === stop.BusStopCode).length - 1
                                ] ?? 0)}
                        />
                    ))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80dvh" }} />
        </TableContainer>
    );
}

function BusSequence({ stop, previous, status, row, play }: {
    stop: BusStopType; previous?: BusStopType; status: StatusType; row?: React.Ref<HTMLTableRowElement>; play: () => void;
}) {
    const [loading, setLoading] = useState(false), [open, setOpen] = useState(false), [arrival, setArrival] = useState<BusArrivalType | null>(null);
    const ref = useRef<HTMLDivElement>(null), { palette } = useTheme();

    useEffect(() => {
        if (!open) return;
        let active = true, timer: ReturnType<typeof setTimeout>;
        function load() {
            const params = new URLSearchParams({ BusStopCode: stop.BusStopCode, ServiceNo: `${stop.ServiceNo}${stop.ServiceSuffix}` });
            fetch(`/api/bus-arrival?${params}`)
                .then(response => { if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`); return response.json(); })
                .then(data => { if (active) setArrival(data); })
                .catch(error => { if (active) console.error("Failed to fetch bus arrivals", error); })
                .finally(() => { if (!active) return; setLoading(false); timer = setTimeout(load, 20_000); });
        }
        load();
        return () => { active = false; clearTimeout(timer); };
    }, [open, stop]);

    useEffect(() => {
        if (!arrival || loading || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        ref.current?.animate([{ borderColor: palette.secondary.light }, { borderColor: palette.primary.main }], 1000);
    }, [arrival, loading, palette.secondary.light, palette.primary.main]);

    return (
        <>
            {(!previous || previous.RoadName !== stop.RoadName) && (
                <TableRow><TableCell align="center" colSpan={8}><Typography>{stop.RoadName}</Typography></TableCell></TableRow>
            )}
            <TableRow ref={row} sx={theme => ({
                backgroundColor: { current: "secondary.light", next: "primary.light", previous: undefined, later: undefined }[status],
                ...theme.applyStyles("dark", {
                    backgroundColor: { current: "secondary.dark", next: "primary.dark", previous: undefined, later: undefined }[status],
                }),
            })}>
                <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                    <IconButton aria-label="Play video" size="small" onClick={play}><PlayCircleIcon /></IconButton>
                </TableCell>
                <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{stop.StopSequence}</TableCell>
                <TableCell align="center">{stop.Distance.toFixed(1)}</TableCell>
                <TableCell align="center"><StopCaplet code={stop.BusStopCode} to={`/stop/${encodeURIComponent(stop.BusStopCode)}`} /></TableCell>
                <TableCell align="left" colSpan={2}>
                    <Link component={RouterLink} to={`/stop/${encodeURIComponent(stop.BusStopCode)}`} underline="hover">{stop.BusStopName}</Link>
                </TableCell>
                <TableCell align="left">
                    {stop.StnCode?.map((codes, i, list) => (
                        <Box key={i}>
                            <Link
                                component={RouterLink} to={`/station/${slugifyStation(stop.StnName[i])}`} variant="body2" underline="hover"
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
                        onClick={() => { if (!open) setLoading(true); setOpen(prev => !prev); }}
                    >
                        {loading ? <SyncIcon /> : open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                    </IconButton>
                </TableCell>
            </TableRow>
            <TableRow>
                <TableCell colSpan={8} sx={{ p: 0, borderBottom: 0 }}>
                    <Collapse in={open && !loading}>
                        <Container ref={ref} maxWidth={false} sx={{ border: 1, borderColor: "primary.main", p: 0, textAlign: "center" }}>
                            <Grid container>
                                <Grid size={{ xs: 6, md: 3 }}><BusArrival stop={stop} arrival={arrival} open={open} /></Grid>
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

function BusAltRoutes({ stop }: { stop: BusStopType }) {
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
                                <Link key={code} component={RouterLink} to={`/bus/${code}`} underline="hover">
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
                                component={RouterLink} to={`/station/${slugifyStation(stop.StnName[i])}`} variant="body2" underline="hover"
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

function BusFirstLast({ stop }: { stop: BusStopType }) {
    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            <Typography>First / Last Bus</Typography>
            <Table size="small" aria-label="First and last bus timings">
                <TableHead>
                    <TableRow>
                        <TableCell>Day</TableCell>
                        <TableCell align="center" scope="col">Mon–Fri</TableCell>
                        <TableCell align="center" scope="col">Sat</TableCell>
                        <TableCell align="center" scope="col">Sun / PH</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {[
                        ["First", stop.WD_FirstBus, stop.SAT_FirstBus, stop.SUN_FirstBus],
                        ["Last", stop.WD_LastBus, stop.SAT_LastBus, stop.SUN_LastBus],
                    ].map(([label, weekday, saturday, sunday]) => (
                        <TableRow key={label}>
                            <TableCell component="th" scope="row">{label}</TableCell>
                            <TableCell align="center">{weekday}</TableCell>
                            <TableCell align="center">{saturday}</TableCell>
                            <TableCell align="center">{sunday}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Box>
    );
}

function BusArrival({ stop, arrival, open }: { stop: BusStopType; arrival: BusArrivalType | null; open: boolean }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { if (!open) return; const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer); }, [open]);
    const service = arrival?.Services[0];
    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            {service ? (
                <>
                    <Typography sx={{ mb: 1 }}>Next Bus</Typography>
                    <Stack direction="row" sx={{ justifyContent: "space-evenly", gap: 1 }}>
                        {[service.NextBus, service.NextBus2, service.NextBus3]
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
