import { useMemo } from "react";
import { Chip, Stack, Typography } from "@mui/material";
import { useBusService } from "../../hooks/useBus";
import { getBusOperator, busThemeMap, formatBusRoute, getBusType } from "../../lib/bus";
import { nodeHref } from "../../lib/transport";
import { useBusMap } from "../../maps/useBusMap";
import Tabs from "../shared/Tabs";
import { BusCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { Link as RouterLink } from "react-router";
import { MediaLayout } from "../shared/Section";
import ServicePage from "../shared/ServicePage";
import Video from "../shared/Video";
import VolumeOverlay from "../volume/VolumeOverlay";
import VolumeTable from "../volume/VolumeTable";
import BusCalls from "./BusCalls";
import type { loadBus } from "../../server/services.server";

export default function BusPage({ data }: { data: Awaited<ReturnType<typeof loadBus>> }) {
    const { code, pack, category, description, descriptions, now, services } = data, type = getBusType(code)?.name;
    const {
        direction, view, route, service, video, call, map, active, volume, overlay, change, select, iframe, play, statuses,
    } = useBusService(data);
    const container = useBusMap({ service, network: map, route, statuses, onPlay: play, volume: overlay, onSelect: volume.setSelected });
    const operator = getBusOperator(code, service.Operator);
    const rows = useMemo(() => active ? route.map(({ id, code, name }) => ({
        id, code, name, to: nodeHref("stop", code), caplet: <BusCaplet code={code} />,
    })) : [], [active, route]);
    return (
        <ServicePage
            mode="bus" title="Bus Stops" view={view} onChange={change}
            header={
                <Header
                    breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: [category, code].filter(Boolean).join(" ") }]}
                    badge={<BusCaplet code={code} large />}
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
                        {
                            label: pack?.operator, to: `/bus?view=operator#${encodeURIComponent(`operator-${pack?.operator}`)}`,
                            color: busThemeMap[operator ?? ""],
                        },
                        { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                        { label: pack?.name, to: `/bus?view=package#${encodeURIComponent(`package-${pack?.name}`)}` },
                    ].filter(({ label }) => Boolean(label)).map(({ label, to, color }) => (
                        <Chip
                            key={label} label={label} component={RouterLink} to={to} clickable
                            sx={color ? {
                                bgcolor: color, color: operator === "GAS" ? "common.black" : "common.white",
                                "&:hover, &.Mui-focusVisible": { bgcolor: color },
                            } : undefined}
                        />
                    ))}
                </Header>
            }
            map={
                <MediaLayout>
                    <MapView
                        ref={container} variant={active ? "overview" : undefined}
                        label={`Map of bus service ${service.ServiceNo} direction ${service.Direction}`}
                    >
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
        >
            {view === "info" ? <BusCalls
                route={route} service={service} now={now} statuses={statuses} target={call?.id}
                onPlay={video ? play : undefined}
            /> : <VolumeTable mode="bus" state={volume} origins={rows.slice(0, -1)} dests={rows.slice(1)} />}
        </ServicePage>
    );
}
