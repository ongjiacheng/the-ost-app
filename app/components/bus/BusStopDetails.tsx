import { useState } from "react";
import { Link as RouterLink } from "react-router";
import { Box, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useBusArrivals } from "../../hooks/useBus";
import { useClock } from "../../hooks/usePolling";
import { getBusPredictions, groupBusServices, type BusCall, type BusService } from "../../lib/bus";
import { columns, weekdays } from "../../lib/time";
import { nodeHref } from "../../lib/transport";
import BusArrivalDisplay from "./BusArrival";
import Tabs from "../shared/Tabs";
import { BusCaplet, ExitCaplet, StationCaplet } from "../shared/Caplet";
import { SectionHeader } from "../shared/Section";
import BusServices from "./BusServices";

type Props = { stop: BusCall; service: BusService; now: number };

export default function BusStopDetails({ stop, service, now }: Props) {
    const [tab, setTab] = useState<"arrivals" | "services" | "timings">("arrivals");
    const arrival = useBusArrivals(stop.code, service.ServiceNo, tab === "arrivals"), time = useClock(now, tab === "arrivals");
    const row = arrival?.Services.find(item => item.ServiceNo === `${stop.ServiceNo}${stop.ServiceSuffix}`);
    const arrivals = !arrival ? arrival : row ? getBusPredictions(row).filter(bus =>
        Number.isFinite(Date.parse(bus?.EstimatedArrival))
        && (!service.OriginCode || bus.OriginCode === service.OriginCode)
        && (!service.DestinationCode || bus.DestinationCode === service.DestinationCode)
        && (!stop.repeated || Number(bus.VisitNumber || 1) === stop.visit)
    ) : [];
    const services = groupBusServices(stop.AltSvcNo.map((number, index) => `${number}${stop.AltSvcSuffix[index]}`));
    return (
        <Paper component="section" aria-label={`Details for ${stop.name}`} variant="outlined" sx={{
            p: 2, m: 1, textAlign: { xs: "center", md: "left" },
        }}>
            <SectionHeader
                variant="h6"
                title={<Link
                    component={RouterLink} to={nodeHref("stop", stop.code)}
                    sx={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}
                ><BusCaplet code={stop.code} />{stop.name}</Link>}
                action={<Tabs<"arrivals" | "services" | "timings">
                    ariaLabel="Selected bus stop information" value={tab} onChange={setTab}
                    options={[
                        { value: "arrivals", label: "Arrivals" }, { value: "timings", label: "First / Last" },
                        { value: "services", label: "Other Services" },
                    ]}
                />}
            />
            {tab === "arrivals" ? arrivals === undefined ? <Typography role="status">Loading arrivals…</Typography>
                : !arrivals?.length ? <Typography role="status">Arrivals unavailable.</Typography> : (
                    <Stack direction="row" spacing={{ xs: 1, sm: 3 }}>
                        {arrivals.map((bus, index) => <Stack
                            key={`${bus.EstimatedArrival}-${index}`} spacing={1} sx={{ flex: 1, minWidth: 0, alignItems: "center" }}
                        >
                            <Typography variant="body2">{["Next", "2nd", "3rd"][index]}</Typography>
                            <BusArrivalDisplay bus={bus} time={time} index={index} count={arrivals.length} schedule={stop} />
                        </Stack>)}
                    </Stack>
                ) : tab === "timings" ? (
                    <Stack spacing={2}>
                        <Box sx={{ overflowX: "auto" }}>
                            <Table aria-label="First and last bus timings">
                                <TableHead><TableRow>
                                    <TableCell />
                                    {columns.map(key => <TableCell key={key} align="center">{weekdays[key]}</TableCell>)}
                                </TableRow></TableHead>
                                <TableBody>{(["First", "Last"] as const).map(label => <TableRow key={label}>
                                    <TableCell component="th" scope="row" align="center">{label}</TableCell>
                                    {columns.map(key => <TableCell key={key} align="center">{stop[`${key}_${label}Bus`] || "—"}</TableCell>)}
                                </TableRow>)}</TableBody>
                            </Table>
                        </Box>
                        <Box sx={{ overflowX: "auto" }}>
                            <Table aria-label="Bus service frequency in minutes">
                                <TableHead><TableRow>
                                    <TableCell />
                                    {["AM Peak", "AM Off Peak", "PM Peak", "PM Off Peak"].map(label => (
                                        <TableCell key={label} align="center">{label}</TableCell>
                                    ))}
                                </TableRow></TableHead>
                                <TableBody><TableRow>
                                    <TableCell component="th" scope="row" align="center">Frequency (minutes)</TableCell>
                                    {[service.AM_Peak_Freq, service.AM_Offpeak_Freq, service.PM_Peak_Freq, service.PM_Offpeak_Freq].map((val, i) => (
                                        <TableCell key={i} align="center">{val || "—"}</TableCell>
                                    ))}
                                </TableRow></TableBody>
                            </Table>
                        </Box>
                    </Stack>
                ) : <Stack spacing={2}>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, justifyContent: { xs: "center", md: "flex-start" } }}>
                        {!services.length && <Typography>No other services at this stop.</Typography>}
                        <BusServices services={services} sx={{ justifyContent: { xs: "center", md: "flex-start" } }} />
                    </Box>
                    {stop.StnCode.map((codes, index) => <Link
                        key={`${codes}-${index}`} component={RouterLink} to={nodeHref("station", stop.StnName[index])}
                        sx={{
                            display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 0.5,
                            alignSelf: { xs: "center", md: "flex-start" },
                        }}
                    >
                        <StationCaplet code={codes} />{stop.StnName[index]} Exit <ExitCaplet exit={stop.StnExit[index]} />
                    </Link>)}
                </Stack>}
        </Paper>
    );
}
