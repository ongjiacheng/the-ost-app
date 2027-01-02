import { useMemo } from "react";
import { Box, Chip, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { useBusService } from "../../../hooks/beta/useBus";
import type { VolumeState } from "../../../hooks/useVolumeData";
import { formatBusRoute, getBusType } from "../../../lib/bus/catalog";
import { nodeHref } from "../../../lib/transport";
import { useBusMap, type BusMapOptions } from "../../../maps/beta/useBusMap";
import Tabs from "../../Tabs";
import { BusCaplet, StopCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { PageLink as RouterLink } from "../shared/PageLink";
import Section from "../shared/Section";
import ServicePage from "../shared/ServicePage";
import Video from "../shared/Video";
import VolumeTable from "../volume/VolumeTable";
import BusCalls from "./BusCalls";
import BusStopDetails from "./BusStopDetails";
import type { BusCall } from "../../../lib/bus/types";
import type { loadBus } from "../../../server/beta/services.server";

function BusMap(props: BusMapOptions) {
    const { container } = useBusMap(props);
    return <MapView containerRef={container} volume={props.volume} onFlow={props.onFlow} onClear={() => props.onSelect?.(null)} />;
}

function BusVolume({ route, state }: { route: BusCall[]; state: VolumeState }) {
    const rows = useMemo(() => route.map(({ id, code, name }) => ({
        key: id, id, code, name, to: nodeHref("stop", code), caplet: <StopCaplet code={code} />,
    })), [route]);
    const origins = useMemo(() => rows.slice(0, -1), [rows]), dests = useMemo(() => rows.slice(1), [rows]);
    return <VolumeTable mode="bus" origins={origins} dests={dests} directed state={state} />;
}

export default function BusPage({ data }: { data: Awaited<ReturnType<typeof loadBus>> }) {
    const { code, pack, category, description, descriptions, now, services } = data, type = getBusType(code)?.name;
    const {
        direction, view, route, service, video, call, map, active, details, volume, overlay, change, select, iframe, play, statuses,
    } = useBusService(data);
    return (
        <ServicePage
            mode="bus" view={view} onChange={change}
            map={
                <BusMap
                    service={service} network={map} route={route} statuses={statuses} onPlay={play}
                    volume={overlay} onSelect={volume.setSelected} onFlow={volume.setFlow}
                />
            }
            media={video && (
                <Video
                    id={video.videoId} iframe={iframe} title={video.title}
                    published={video.publishedAt} start={call?.time ?? 0}
                />
            )}
            details={<>
                {!active && details.stop && <BusStopDetails
                    stop={details.stop} tab={details.tab} onChange={details.change} now={now} arrivals={details.arrivals}
                />}
                <Section title="Service Frequency" action={services.length > 1 && (
                    <Stack direction="row" sx={{ alignItems: "center", gap: 1 }}>
                        <Typography>Direction</Typography>
                        <Tabs
                            ariaLabel="Direction" value={direction} onChange={select}
                            options={services.map(item => ({
                                value: item.Direction, label: item.Direction,
                                ariaLabel: `Direction ${item.Direction} to ${item.DestinationName}`,
                            }))}
                        />
                    </Stack>
                )}>
                    <Box sx={{ overflowX: "auto" }}>
                        <Table aria-label="Bus service frequency in minutes" sx={{ minWidth: 480, "& .MuiTableCell-root": { textAlign: "center" } }}>
                            <TableHead><TableRow>
                                <TableCell />
                                {["AM Peak", "AM Off-Peak", "PM Peak", "PM Off-Peak"].map(label => (
                                    <TableCell key={label}><Typography>{label}</Typography></TableCell>
                                ))}
                            </TableRow></TableHead>
                            <TableBody><TableRow>
                                <TableCell>Frequency (mins)</TableCell>
                                {[service.AM_Peak_Freq, service.AM_Offpeak_Freq, service.PM_Peak_Freq, service.PM_Offpeak_Freq].map((val, i) => (
                                    <TableCell key={i}><Typography>{val}</Typography></TableCell>
                                ))}
                            </TableRow></TableBody>
                        </Table>
                    </Box>
                </Section>
            </>}
            info={<BusCalls
                target={call?.id} route={route} onPlay={play} statuses={statuses} selected={details.stop?.id}
                onSelect={details.select} playable={Boolean(video)}
            />}
            volume={<BusVolume route={route} state={volume} />}
        >
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: [category, code].filter(Boolean).join(" ") }]}
                badge={<BusCaplet code={code} operator={service.Operator} large />}
                title={formatBusRoute(service)}
                description={descriptions[direction] ?? description}
            >
                {[
                    { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                    { label: pack?.operator, to: `/bus?view=operator#${encodeURIComponent(`operator-${pack?.operator}`)}` },
                ].filter(({ label }) => Boolean(label)).map(({ label, to }) => (
                    <Chip key={label} label={label} component={RouterLink} to={to} clickable />
                ))}
            </Header>
        </ServicePage>
    );
}
