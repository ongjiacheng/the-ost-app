import { PageLink as RouterLink } from "../layout/PageLink";
import { Box, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useClock } from "../../../hooks/useClock";
import type { BusDetailsTab } from "../../../hooks/beta/useBusDetails";
import { groupBusServices } from "../../../lib/beta/bus/catalog";
import { columns, weekdays } from "../../../lib/time";
import { nodeHref, serviceHref } from "../../../lib/transport";
import BusArrivalDisplay from "./BusArrival";
import Tabs from "../../Tabs";
import ExitCaplet from "../caplet/ExitCaplet";
import BusServices from "./BusServices";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import type { BusArrival, BusCall } from "../../../lib/bus/types";

type Props = {
    stop: BusCall; tab: BusDetailsTab; onChange: (tab: BusDetailsTab) => void; now: number;
    arrivals: BusArrival["Services"][number]["NextBus"][] | null | undefined;
};

export default function BusStopDetails({ stop, tab, onChange, now, arrivals }: Props) {
    const time = useClock(now, tab === "arrivals");
    const services = groupBusServices(stop.AltSvcNo.map((number, index) => `${number}${stop.AltSvcSuffix[index]}`));
    return (
        <Paper component="section" aria-label="Selected bus stop" variant="outlined" sx={{
            p: 2, mb: 3, textAlign: { xs: "center", md: "left" },
        }}>
            <Stack direction={{ xs: "column", md: "row" }} sx={{
                flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 2, mb: 2,
            }}>
                <Box sx={{
                    display: "flex", flexDirection: { xs: "column", md: "row" }, flexWrap: "wrap", gap: { xs: 1, md: 3 },
                    alignItems: "center", flex: { md: "1 1 420px" }, minWidth: 0, maxWidth: "100%",
                }}>
                    <Typography component="h2" variant="h6" sx={{ flex: { md: "1 1 auto" }, maxWidth: "100%", overflowWrap: "anywhere" }}>
                        <Link
                            component={RouterLink} to={nodeHref("stop", stop.code)} underline="hover"
                            sx={{
                                display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 1,
                                justifyContent: { xs: "center", md: "flex-start" },
                            }}
                        ><StopCaplet code={stop.code} />{stop.name}</Link>
                    </Typography>
                    <Stack component="dl" direction="row" sx={{
                        flexWrap: "wrap", flexShrink: 0, maxWidth: "100%", gap: 3, m: 0,
                        justifyContent: { xs: "center", md: "flex-start" },
                    }}>
                        {Object.entries({ Direction: stop.Direction, Stop: stop.StopSequence, ...(stop.repeated ? { Visit: stop.visit } : {}) })
                            .map(([label, value]) => <Box key={label}>
                                <Typography component="dt" variant="caption" color="text.secondary">{label}</Typography>
                                <Typography component="dd" variant="body2" sx={{ m: 0, fontWeight: 600, textAlign: "center" }}>
                                    {value}
                                </Typography>
                            </Box>)}
                    </Stack>
                </Box>
                <Tabs<BusDetailsTab>
                    ariaLabel="Selected bus stop information" value={tab} onChange={onChange}
                    sx={{ flexShrink: 0, alignSelf: "center" }}
                    options={[
                        { value: "arrivals", label: "Live Arrivals" }, { value: "services", label: "Other Services" },
                        { value: "timings", label: "First / Last" },
                    ]}
                />
            </Stack>
            {tab === "arrivals" ? arrivals === undefined ? <Typography role="status">Loading arrivals…</Typography>
                : arrivals === null ? <Typography role="status">Live arrivals unavailable.</Typography>
                : !arrivals.length ? <Typography role="status">No upcoming buses for this direction and visit.</Typography> : (
                    <Stack direction="row" sx={{ flexWrap: "wrap", gap: 3 }}>
                        {arrivals.map((bus, index) => <Stack
                            key={`${bus.EstimatedArrival}-${index}`} sx={{ flex: "1 1 120px", alignItems: "center", gap: 0.75 }}
                        >
                            <Typography variant="body2">{["Next", "2nd", "3rd"][index]}</Typography>
                            <BusArrivalDisplay bus={bus} time={time} index={index} count={arrivals.length} schedule={stop} />
                        </Stack>)}
                    </Stack>
                ) : tab === "timings" ? (
                    <Box sx={{ overflowX: "auto" }}>
                        <Table size="small" aria-label="First and last bus timings" sx={{
                            "& .MuiTableCell-root:first-of-type": { textAlign: { xs: "center", md: "left" } },
                        }}>
                            <TableHead><TableRow>
                                <TableCell>Day</TableCell>
                                {columns.map(key => <TableCell key={key} align="center">{weekdays[key]}</TableCell>)}
                            </TableRow></TableHead>
                            <TableBody>{(["First", "Last"] as const).map(label => <TableRow key={label}>
                                <TableCell component="th" scope="row">{label}</TableCell>
                                {columns.map(key => <TableCell key={key} align="center">{stop[`${key}_${label}Bus`] || "—"}</TableCell>)}
                            </TableRow>)}</TableBody>
                        </Table>
                    </Box>
                ) : <Stack sx={{ gap: 2 }}>
                    <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, justifyContent: { xs: "center", md: "flex-start" } }}>
                        {!services.length && <Typography>No other services at this stop.</Typography>}
                        <BusServices
                            services={services.flat()} href={code => serviceHref({ mode: "bus", code })}
                            sx={{ justifyContent: { xs: "center", md: "flex-start" } }}
                        />
                    </Box>
                    {stop.StnCode.map((codes, index) => <Link
                        key={`${codes}-${index}`} component={RouterLink} to={nodeHref("station", stop.StnName[index])} underline="hover"
                        sx={{
                            display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 0.5,
                            alignSelf: { xs: "center", md: "flex-start" }, justifyContent: { xs: "center", md: "flex-start" },
                        }}
                    >
                        <StationCaplet code={codes} />{stop.StnName[index]} Exit <ExitCaplet exit={stop.StnExit[index]} />
                    </Link>)}
                </Stack>}
        </Paper>
    );
}
