import { PageLink as RouterLink } from "../shared/PageLink";
import { Box, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useClock } from "../../../hooks/useClock";
import type { BusDetailsTab, useBusService } from "../../../hooks/beta/useBus";
import { groupBusServices } from "../../../lib/bus/catalog";
import { columns, weekdays } from "../../../lib/time";
import { nodeHref } from "../../../lib/transport";
import BusArrivalDisplay from "./BusArrival";
import Tabs from "../../Tabs";
import { ExitCaplet, StationCaplet, StopCaplet } from "../shared/Caplet";
import { SectionHeader } from "../shared/Section";
import BusServices from "./BusServices";

type Props = { details: NonNullable<ReturnType<typeof useBusService>["details"]>; now: number };

export default function BusStopDetails({ details: { stop, tab, change, arrivals }, now }: Props) {
    const time = useClock(now, tab === "arrivals");
    const services = groupBusServices(stop.AltSvcNo.map((number, index) => `${number}${stop.AltSvcSuffix[index]}`));
    return (
        <Paper component="section" aria-label="Selected bus stop" variant="outlined" sx={{
            p: 2, mb: 3, textAlign: { xs: "center", md: "left" },
        }}>
            <SectionHeader
                variant="h6"
                title={<Link
                    component={RouterLink} to={nodeHref("stop", stop.code)}
                    sx={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 1 }}
                ><StopCaplet code={stop.code} />{stop.name}</Link>}
                action={<Tabs<BusDetailsTab>
                    ariaLabel="Selected bus stop information" value={tab} onChange={change}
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
