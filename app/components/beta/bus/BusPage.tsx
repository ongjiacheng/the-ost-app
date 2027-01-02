import { PageLink as RouterLink } from "../layout/PageLink";
import { Box, Chip, Stack, Typography } from "@mui/material";
import { useBusService } from "../../../hooks/beta/useBusService";
import { formatBusRoute, getBusType } from "../../../lib/beta/bus/catalog";
import BusCaplet from "../caplet/BusCaplet";
import Header from "../layout/Header";
import Section from "../layout/Section";
import Tabs from "../../Tabs";
import Video from "../video/Video";
import ServicePage from "../service/ServicePage";
import BusCalls from "./BusCalls";
import BusInfo from "./BusInfo";
import BusStopDetails from "./BusStopDetails";
import BusMap from "./BusMap";
import BusVolume from "./BusVolume";
import type { loadBus } from "../../../server/beta/services.server";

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
                    <Box sx={{ overflowX: "auto" }}><BusInfo service={service} /></Box>
                </Section>
            </>}
            info={<BusCalls
                target={call?.id} route={route} onPlay={play} statuses={statuses} selected={details.stop?.id}
                onSelect={details.select} playable={Boolean(video)}
            />}
            volume={<BusVolume route={route} state={volume} />}
        >
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: code }]}
                badge={<BusCaplet code={code} operator={service.Operator} large />}
                title={<Box component="span" sx={{ fontSize: "0.65em" }}>{formatBusRoute(service)}</Box>}
                description={descriptions[direction] ?? description}
            >
                {[
                    { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                    { label: pack?.operator, to: `/bus?${new URLSearchParams({ view: "package", operator: pack?.operator ?? "" })}` },
                ].filter(({ label }) => Boolean(label)).map(({ label, to }) => (
                    <Chip
                        key={label} label={label} component={RouterLink} to={to} clickable
                        sx={{ borderRadius: 1, fontSize: "1rem" }}
                    />
                ))}
            </Header>
        </ServicePage>
    );
}
