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

import StationCaplet from "../StationCaplet";
import StopCaplet from "../StopCaplet";
import { occupancyMap, typeMap } from "../../constants";
import { formatArrival, getBusDayType } from "../../lib/bus";

import type { BusArrivalType, BusServiceType, BusStopType, StatusType, TimecodeType } from "../../types";

export type BusStopsProps = {
    target?: BusStopType;
    route: BusStopType[];
    service: BusServiceType;
    timecodes: Partial<Record<number, TimecodeType[]>>;
    handlePlay: (direction: number, start: number) => void;
    statuses: StatusType[];
};

export default function BusStops({ route, timecodes, handlePlay, statuses, target }: BusStopsProps) {
    const container = useRef<HTMLDivElement>(null);
    const active = useRef<HTMLTableRowElement>(null);
    const playing = statuses.findIndex(status => status === "current" || status === "next");
    const index = playing < 0
        ? route.findIndex(stop => stop.BusStopCode === target?.BusStopCode
            && stop.Direction === target.Direction && stop.StopSequence === target.StopSequence)
        : playing;

    useEffect(() => {
        if (!container.current) return;
        if (!active.current) {
            container.current.scrollTop = 0;
        } else {
            container.current.scrollTop += active.current.getBoundingClientRect().top - container.current.getBoundingClientRect().top;
        }
    }, [index, route]);

    return (
        <TableContainer
            component={Paper}
            ref={container}
            tabIndex={0}
            role="region"
            sx={{ maxHeight: "80vh", scrollBehavior: "smooth", bgcolor: "action.hover" }}
        >
            <Table>
                <TableHead>
                    <TableRow>
                        <TableCell></TableCell>
                        <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
                        <TableCell align="center">km</TableCell>
                        <TableCell align="center">Code</TableCell>
                        <TableCell align="left" colSpan={2}>Name</TableCell>
                        <TableCell align="left">Station</TableCell>
                        <TableCell></TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {route.map((stop, i) => (
                        <BusSequence
                            key={`${stop.ServiceNo}${stop.ServiceSuffix}-${stop.Direction}-${stop.StopSequence}`}
                            currentStop={stop}
                            previousStop={route[i - 1]}
                            status={statuses[i] ?? "later"}
                            activeRef={i === index ? active : undefined}
                            play={() => handlePlay(stop.Direction,
                                timecodes[stop.Direction]?.find(s => s.code === stop.BusStopCode)?.time?.[
                                route.slice(0, i + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1
                                ] ?? 0)}
                        />
                    ))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80vh" }} />
        </TableContainer>
    );
}

function BusSequence({ currentStop, previousStop, status, activeRef, play }: {
    currentStop: BusStopType; previousStop: BusStopType; status: StatusType; activeRef?: React.Ref<HTMLTableRowElement>; play: () => void;
}) {
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [arrival, setArrival] = useState<BusArrivalType | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    const { palette } = useTheme();

    useEffect(() => {
        if (!open) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        function fetchStopData() {
            const params = new URLSearchParams({
                BusStopCode: currentStop.BusStopCode, ServiceNo: `${currentStop.ServiceNo}${currentStop.ServiceSuffix}`,
            });
            fetch(`/api/bus-arrival?${params}`)
                .then(response => {
                    if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                    return response.json() as Promise<BusArrivalType>;
                })
                .then(arrival => {
                    if (!active) return;
                    setArrival(arrival);
                })
                .catch(error => { if (active) console.error("Failed to fetch bus arrivals", error); })
                .finally(() => {
                    if (!active) return;
                    setLoading(false);
                    timer = setTimeout(fetchStopData, 20_000);
                });
        }
        fetchStopData();
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [open, currentStop]);

    useEffect(() => {
        if (!arrival || loading || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        ref.current?.animate([{ borderColor: palette.secondary.light }, { borderColor: palette.primary.main }], 1000);
    }, [arrival, loading, palette.secondary.light, palette.primary.main]);

    function handleDropdown() {
        if (!open) setLoading(true);
        setOpen(prev => !prev);
    }

    return (<>
        {(!previousStop || previousStop.RoadName !== currentStop.RoadName) &&
            <TableRow><TableCell align="center" colSpan={8}><Typography>{currentStop.RoadName}</Typography></TableCell></TableRow>}
        <TableRow ref={activeRef} sx={theme => ({
            backgroundColor: { current: "secondary.light", next: "primary.light", previous: undefined, later: undefined }[status],
            ...theme.applyStyles("dark", {
                backgroundColor: { current: "secondary.dark", next: "primary.dark", previous: undefined, later: undefined }[status],
            }),
        })}>
            <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                <IconButton aria-label="Play video" size="small" onClick={play}><PlayCircleIcon /></IconButton>
            </TableCell>
            <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{currentStop.StopSequence}</TableCell>
            <TableCell align="center">{currentStop.Distance.toFixed(1)}</TableCell>
            <TableCell align="center">
                <StopCaplet code={currentStop.BusStopCode} to={`/stop/${encodeURIComponent(currentStop.BusStopCode)}`} />
            </TableCell>
            <TableCell align="left" colSpan={2}>
                <Link component={RouterLink} to={`/stop/${encodeURIComponent(currentStop.BusStopCode)}`} underline="hover">
                    {currentStop.BusStopName}
                </Link>
            </TableCell>
            <TableCell align="left">
                {currentStop.StnCode?.map((codes, i, a) => (
                    <Box key={i}>
                        <Link
                            component={RouterLink}
                            to={`/station/${currentStop.StnName[i].toLowerCase().replaceAll(" ", "-")}`}
                            variant="body2"
                            underline="hover"
                            sx={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 0.5 }}
                        >
                            <StationCaplet code={codes} />
                        </Link>
                        {i < a.length - 1 && "\n"}
                    </Box>
                ))}
            </TableCell>
            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                <IconButton aria-label="Expand Dropdown" aria-expanded={open} size="small" onClick={handleDropdown}>
                    {loading ? <SyncIcon /> : open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                </IconButton>
            </TableCell>
        </TableRow >
        <TableRow>
            <TableCell colSpan={8} sx={{ p: 0, borderBottom: 0 }}>
                <Collapse in={open && !loading}>
                    <Container ref={ref} maxWidth={false} sx={{ border: 1, borderColor: "primary.main", p: 0, textAlign: "center" }}>
                        <Grid container>
                            <Grid size={{ xs: 6, md: 3 }}><BusArrival stop={currentStop} arrival={arrival} open={open} /></Grid>
                            <Grid size={{ xs: 6, md: 3 }}><BusFirstLast stop={currentStop} /></Grid>
                            <Grid size={{ xs: 12, md: 6 }}><BusAltRoutes stop={currentStop} /></Grid>
                        </Grid>
                    </Container>
                </Collapse>
            </TableCell>
        </TableRow>
    </>);
}

function BusAltRoutes({ stop }: { stop: BusStopType }) {
    const services = [...new Set(stop.AltSvcNo.map((number, i) => `${number}${stop.AltSvcSuffix[i]}`))];
    return (
        <Stack direction="row">
            {services.length > 0 && <Box sx={{ flex: 1, minWidth: 0, p: 1, textAlign: "center" }}>
                <Typography sx={{ mb: 1 }}>Other Services</Typography>
                {services.map(code => (
                    <Link key={code} component={RouterLink} to={`/bus/${code}`} underline="hover" sx={{ display: "inline-block", mr: 1 }}>
                        {code}
                    </Link>
                ))}
            </Box>}
            {stop.StnCode.length > 0 && <Box sx={{ flex: 1, minWidth: 0, p: 1, textAlign: "center" }}>
                <Typography sx={{ mb: 1 }}>Nearby Stations</Typography>
                {stop.StnCode.map((codes, i, a) => (
                    <Box key={i}>
                        <Link
                            component={RouterLink}
                            to={`/station/${stop.StnName[i].toLowerCase().replaceAll(" ", "-")}`}
                            variant="body2"
                            underline="hover"
                            sx={{ display: "inline-flex", alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: 0.5 }}
                        >
                            <StationCaplet code={codes} />
                            {`${stop.StnName[i]} Exit ${stop.StnExit[i]}`}
                        </Link>
                        {i < a.length - 1 && "\n"}
                    </Box>
                ))}
            </Box>}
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
    const [, setTick] = useState(0);
    useEffect(() => {
        if (!open) return;
        const timer = setInterval(() => setTick(tick => tick + 1), 1000);
        return () => clearInterval(timer);
    }, [open]);
    const service = arrival?.Services[0];
    const now = new Date().getTime();

    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            {service ? <>
                <Typography sx={{ mb: 1 }}>Next Bus</Typography>
                <Stack direction="row" sx={{ justifyContent: "space-evenly", gap: 1 }}>
                    {[service.NextBus, service.NextBus2, service.NextBus3]
                        .filter(timing => Number.isFinite(Date.parse(timing?.EstimatedArrival)))
                        .map((timing, i, buses) => {
                        const estimated = Date.parse(timing.EstimatedArrival);
                        const seconds = Math.ceil((estimated - now) / 1000);
                        let timer = formatArrival(estimated, now);
                        if (((seconds - 1) % 4 + 4) % 4 >= 2 && (i === 0 || i === buses.length - 1)) {
                            const prefix = getBusDayType(estimated);
                            const day = new Date(estimated + (8 - 3) * 3_600_000);
                            for (const label of ["First", "Last"] as const) {
                                if (i !== (label === "First" ? 0 : buses.length - 1)) continue;
                                const hhmm = stop[`${prefix}_${label}Bus`]?.replace(":", "");
                                if (!hhmm || !/^([01]\d|2[0-3])[0-5]\d$/.test(hhmm)) continue;
                                const scheduled = ((+hhmm.slice(0, 2) + 24 - 3) % 24 * 60 + +hhmm.slice(2)) * 60_000;
                                const delay = day.getTime() % 86_400_000 - scheduled;
                                if (label === "First" ? delay <= 300_000 : delay >= -300_000) {
                                    timer = label;
                                    break;
                                }
                            }
                        }
                        const load = occupancyMap[timing.Load];
                        const description = `${typeMap[timing.Type] ?? "Bus"} · ${load ? load + " occupancy" : "Occupancy unavailable"}`;
                        return (
                            <Stack key={i} sx={{ flex: 1, alignItems: "center", gap: 0.5 }}>
                                <Typography sx={{ fontFamily: "monospace", whiteSpace: "pre", minWidth: "3.5rem", textAlign: "center" }}>
                                    {timer}
                                </Typography>
                                {(timing.Type || load) && (
                                    <Chip
                                        label={typeMap[timing.Type] ?? (timing.Type || "Bus")}
                                        sx={{ width: "4rem", flexShrink: 0 }}
                                        size="small"
                                        title={description}
                                        aria-label={description}
                                        color={timing.Load === "SEA" ? "success" : timing.Load === "SDA" ? "warning"
                                            : timing.Load === "LSD" ? "error" : "default"}
                                    />
                                )}
                            </Stack>
                        );
                    })}
                </Stack>
            </> : <Typography>Arrivals Unavailable</Typography>}
        </Box>
    );
}
