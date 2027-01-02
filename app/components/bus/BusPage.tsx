import { useMemo, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router";
import { Box, Chip, Stack, Typography } from "@mui/material";
import { useVolumeData } from "../../hooks/useVolumeData";
import { usePlayback } from "../../hooks/usePlayback";
import { buildBusCalls, resolveBusCall, selectBusDirection } from "../../lib/bus/calls";
import { busThemeMap, getBusType } from "../../lib/bus/catalog";
import { buildBusTracks } from "../../lib/geometry";
import { buildBusVolume } from "../../lib/volume/bus";
import Header from "../layout/Header";
import Tabs from "../Tabs";
import Video from "../video/Video";
import ServicePage from "../service/ServicePage";
import BusCalls from "./BusCalls";
import BusInfo from "./BusInfo";
import BusMap from "./BusMap";
import BusVolume from "./BusVolume";
import type { View } from "../../lib/transport";
import type { loadBus } from "../../server/services.server";
import type { PlaybackStatus } from "../../lib/video";

export default function BusPage({ data }: { data: Awaited<ReturnType<typeof loadBus>> }) {
    const { code, pack, category, description, descriptions, now, routes, services, hyperlapses, maps, timecodes } = data;
    const type = getBusType(code)?.name;
    const [params] = useSearchParams();
    const target = resolveBusCall(routes, params);
    const [direction, setDirection] = useState(() => selectBusDirection(routes, services, params, now, target));
    const [view, setView] = useState<View>("info");
    const route = useMemo(() => buildBusCalls(routes, direction, timecodes[direction]), [routes, direction, timecodes]);
    const service = services.find(item => item.Direction === direction)!, hyperlapse = hyperlapses.find(item => item.Direction === direction);
    const call = route.find(stop => stop.Direction === target?.Direction && stop.StopSequence === target.StopSequence);
    const map = useMemo(
        () => ({ ...maps, features: maps.features.filter(feature => String(feature.properties?.direction) === String(direction)) }),
        [maps, direction]
    );
    const paths = useMemo(
        () => buildBusTracks(map.features, route.map(stop => ({ lng: stop.Longitude, lat: stop.Latitude, distance: stop.Distance }))),
        [map, route]
    );
    const active = view === "volume";
    const volume = useVolumeData(active, {
        mode: "bus", origins: route.slice(0, -1).map(stop => stop.code), dests: route.slice(1).map(stop => stop.code), service: code, direction,
    });
    const { entry, filter, selected, flow, estimated, data: counts } = volume;
    const overlay = useMemo(() => active && counts ? buildBusVolume(
        route, paths, counts, filter, typeof selected === "number" ? selected : null, flow, estimated ? entry?.capacity : undefined
    ) : null, [active, counts, entry, estimated, filter, flow, paths, route, selected]);

    const [state, setState] = useState<{ videoId: string; direction: number; statuses: PlaybackStatus[] } | null>(null);
    const statuses = state?.videoId === hyperlapse?.videoId && state?.direction === direction ? state.statuses : [];
    const { iframe, seek: play } = usePlayback(time => {
        if (!hyperlapse) return;
        let earliest = Infinity, next: number | null = null;
        const updated: PlaybackStatus[] = [];
        route.forEach(({ time: at }, index) => {
            updated.push(at !== undefined && at + 3 <= time ? "previous" : "later");
            if (at !== undefined && at + 3 > time && at < earliest) [earliest, next] = [at, index];
        });
        if (next !== null) updated[next] = time >= earliest ? "current" : "next";
        setState(previous => previous?.videoId === hyperlapse.videoId && previous.direction === direction &&
            previous.statuses.length === updated.length && previous.statuses.every((status, index) => status === updated[index])
            ? previous : { videoId: hyperlapse.videoId, direction, statuses: updated });
    });

    return (
        <ServicePage
            mode="bus" view={view} onChange={next => { setView(next); if (next === "info") volume.setSelected(null); }}
            map={
                <BusMap
                    service={service} network={map} route={route} statuses={statuses} onPlay={play}
                    volume={overlay} onSelect={volume.setSelected} onFlow={volume.setFlow}
                />
            }
            media={hyperlapse && (
                <Video id={hyperlapse.videoId} iframe={iframe} title={hyperlapse.title} published={hyperlapse.publishedAt} start={call?.time ?? 0} />
            )}
            info={<BusCalls target={call?.id} route={route} onPlay={play} statuses={statuses} />}
            volume={<BusVolume route={route} state={volume} />}
        >
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: code }]}
                title={`Bus Service ${code}`}
                action={services.length > 1 && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Typography>Direction</Typography>
                        <Tabs
                            ariaLabel="Direction" value={direction}
                            options={services.map(item => ({
                                value: item.Direction, label: item.Direction, ariaLabel: `Direction ${item.Direction} to ${item.DestinationName}`,
                            }))}
                            onChange={value => { setDirection(value); setView("info"); volume.setSelected(null); }}
                        />
                    </Stack>
                )}
            >
                {[
                    {
                        label: pack?.operator, to: `/bus?${new URLSearchParams({ view: "package", operator: pack?.operator ?? "" })}`,
                        color: busThemeMap[service.Operator],
                    },
                    { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                    { label: pack?.name, to: `/bus?view=package#${encodeURIComponent(`package-${pack?.name}`)}` },
                ].filter(({ label }) => Boolean(label)).map(({ label, to, color }) => (
                    <Chip
                        key={label} label={label} component={RouterLink} to={to} clickable
                        sx={{
                            borderRadius: 1, fontSize: "1rem",
                            ...(color && {
                                bgcolor: color.light, color: service.Operator === "GAS" ? "common.black" : "common.white",
                                "&:hover, &.Mui-focusVisible": { bgcolor: color.light },
                            }),
                        }}
                    />
                ))}
            </Header>
            <Typography component="p" sx={{ color: "text.secondary", textAlign: { xs: "center", md: "left" } }}>
                {descriptions[direction] ?? description}
            </Typography>
            <Box sx={{ mt: 1 }}><BusInfo service={service} /></Box>
        </ServicePage>
    );
}
