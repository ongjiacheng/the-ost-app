import { useMemo } from "react";
import { Box, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useBusService } from "../../../hooks/beta/useBus";
import { formatBusRoute, getBusType } from "../../../lib/bus/catalog";
import { nodeHref } from "../../../lib/transport";
import { useBusMap } from "../../../maps/beta/useBusMap";
import Tabs from "../../Tabs";
import { BusCaplet, StopCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { PageLink as RouterLink } from "../shared/PageLink";
import { MediaLayout } from "../shared/Section";
import ServicePage from "../shared/ServicePage";
import Video from "../shared/Video";
import VolumeOverlay from "../volume/VolumeOverlay";
import VolumeTable from "../volume/VolumeTable";
import BusCalls from "./BusCalls";
import BusStopDetails from "./BusStopDetails";
import type { loadBus } from "../../../server/beta/services.server";

export default function BusPage({ data }: { data: Awaited<ReturnType<typeof loadBus>> }) {
    const { code, pack, category, description, descriptions, now, services } = data, type = getBusType(code)?.name;
    const {
        direction, view, route, service, video, call, map, active, playing, details, pick, volume, overlay, change, select, iframe, play, statuses,
    } = useBusService(data);
    const container = useBusMap({ service, network: map, route, statuses, onPlay: play, volume: overlay, onSelect: volume.setSelected });
    const rows = useMemo(() => active ? route.map(({ id, code, name }) => ({
        id, code, name, to: nodeHref("stop", code), caplet: <StopCaplet code={code} />,
    })) : [], [active, route]);
    return (
        <ServicePage
            mode="bus" title="Bus Stops" view={view} onChange={change}
            header={<>
                <Header
                    breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: [category, code].filter(Boolean).join(" ") }]}
                    badge={<BusCaplet code={code} operator={service.Operator} large />}
                    title={formatBusRoute(service)}
                    description={descriptions[direction] ?? description}
                    action={services.length > 1 && (
                        <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                            <Typography>Direction</Typography>
                            <Tabs
                                ariaLabel="Direction" value={direction} onChange={select}
                                options={services.map(item => ({
                                    value: item.Direction, label: item.Direction,
                                    ariaLabel: `Direction ${item.Direction} to ${item.DestinationName}`,
                                }))}
                            />
                        </Stack>
                    )}
                >
                    {[
                        { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                        { label: pack?.operator, to: `/bus?view=operator#${encodeURIComponent(`operator-${pack?.operator}`)}` },
                    ].filter(({ label }) => Boolean(label)).map(({ label, to }) => (
                        <Chip key={label} label={label} component={RouterLink} to={to} clickable />
                    ))}
                </Header>
                <Box sx={{ mt: 1, overflowX: "auto" }}>
                    <Table aria-label="Bus service frequency in minutes">
                        <TableHead><TableRow>
                            <TableCell align="center"><Typography /></TableCell>
                            {["AM Peak", "AM Off Peak", "PM Peak", "PM Off Peak"].map(label => (
                                <TableCell key={label} align="center"><Typography>{label}</Typography></TableCell>
                            ))}
                        </TableRow></TableHead>
                        <TableBody><TableRow>
                            <TableCell align="center"><Typography>Frequency (minutes)</Typography></TableCell>
                            {[service.AM_Peak_Freq, service.AM_Offpeak_Freq, service.PM_Peak_Freq, service.PM_Offpeak_Freq].map((val, i) => (
                                <TableCell key={i} align="center"><Typography>{val}</Typography></TableCell>
                            ))}
                        </TableRow></TableBody>
                    </Table>
                </Box>
            </>}
            map={
                <MediaLayout>
                    <MapView ref={container} label={`Map of bus service ${service.ServiceNo} direction ${service.Direction}`}>
                        {overlay && <VolumeOverlay volume={overlay} onFlow={volume.setFlow} onClear={() => volume.setSelected(null)} />}
                    </MapView>
                    {view === "info" && video && (
                        <Video
                            id={video.videoId} ref={iframe} title={video.title}
                            published={video.publishedAt} start={call?.time ?? 0}
                        />
                    )}
                </MediaLayout>
            }
            details={!playing && !active && details && <BusStopDetails details={details} now={now} />}
        >
            {view === "info" ? <BusCalls
                route={route} statuses={statuses} target={call?.id} selected={details?.stop.id}
                onPlay={video ? play : undefined} onSelect={pick}
            /> : <VolumeTable mode="bus" state={volume} origins={rows.slice(0, -1)} dests={rows.slice(1)} />}
        </ServicePage>
    );
}
