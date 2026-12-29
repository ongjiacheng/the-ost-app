import { useCallback, useMemo, useState } from "react";
import { Link as RouterLink, useSearchParams } from "react-router";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import busPackage from "../assets/bus_package.json";
import busType from "../assets/bus_type.json";

import Header from "../components/Header";
import Toggle from "../components/Toggle";
import Video from "../components/Video";
import BusInfo from "../components/bus/BusInfo";
import BusMap from "../components/bus/BusMap";
import BusStops from "../components/bus/BusStops";
import BusVolume from "../components/bus/BusVolume";
import { useYouTube } from "../hooks/useYouTube";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, LineString } from "geojson";
import type { BusRouteType, HyperlapseType, StatusType, TimecodeType } from "../types";
import type { Route } from "./+types/bus_.$bus";

export function meta({ loaderData }: Route.MetaArgs) {
    return [
        {
            title: [
                loaderData.pack?.operator, loaderData.category, `Bus Service ${loaderData.serviceNo} | One Stop Transport`
            ].filter(Boolean).join(" ")
        },
        { name: "description", content: loaderData.description }
    ];
}

export async function loader({ params }: Route.LoaderArgs) {
    const serviceNo = params.bus;
    const [bus, hyperlapses, maps, timecodes] = await Promise.all([
        fetchJson<BusRouteType>(`bus/${serviceNo}.json`, { error: "Failed to fetch bus service.", optional: true })
            .then(data => data ?? { stops: [], services: [] }),
        fetchJson<HyperlapseType[]>(`hyperlapse/${serviceNo}.json`, { optional: true }).then(data => data ?? []),
        fetchJson<FeatureCollection<LineString>>(`map/${serviceNo}.geojson`, { optional: true }).then(data => data as FeatureCollection<LineString>),
        Promise.all([1, 2].map(direction =>
            fetchJson<TimecodeType[]>(`timecodes/${serviceNo}_${direction}.json`, { optional: true })
        )).then(data => Object.fromEntries(data.flatMap((timecodes, index) => timecodes ? [[index + 1, timecodes]] : [])))
    ]);
    const { stops: routes, services } = bus;

    const pack = busPackage.find(pack => pack.services.flat().includes(serviceNo));
    const category = busType.find(type => type.services.flat().includes(serviceNo))?.type;
    const service = services.find(service => service.Direction === 1) ?? services[0];
    const route = routes.filter(stop => stop.Direction === (service?.Direction ?? 1)).sort((a, b) => a.StopSequence - b.StopSequence);
    const distance = route.length ? Number((route.at(-1)!.Distance - route[0].Distance).toFixed(1)) : 0;
    const duration = route.length ? Math.max(5, Math.round((route.length + 2 * distance - 0.008 * distance ** 2) / 5) * 5) : 0;
    const description = [pack?.operator, category, "Bus Service", serviceNo].filter(Boolean).join(" ")
        + (service?.OriginName && (service.LoopDesc || service.DestinationName)
            ? ` connects ${service.OriginName} with ${service.LoopDesc || service.DestinationName}${service.LoopDesc ? " in a loop" : ""}`
            : " operates in Singapore")
        + (route.length ? `, covering ${route.length} stops and ${distance} km in about ${duration} mins.` : ".");

    return { serviceNo, pack, category, description, routes, services, hyperlapses, maps, timecodes };
}

export default function Bus({
    loaderData: { serviceNo, pack, category, description, routes, services, hyperlapses, maps, timecodes }
}: Route.ComponentProps) {
    const type = busType.find(item => item.services.flat().includes(serviceNo))?.name;
    const [searchParams] = useSearchParams();
    const target = routes.filter(stop => stop.BusStopCode === searchParams.get("stop"))[Math.max(0, Number(searchParams.get("visit") || 1) - 1)];
    const [direction, setDirection] = useState(
        target?.Direction ?? services.find(service => service.Direction === Number(searchParams.get("direction")))?.Direction ?? 1
    );
    const [journey, setJourney] = useState(false);
    const [volume, setVolume] = useState<string | null>(null);
    const route = useMemo(() => routes.filter(stop => stop.Direction === direction), [routes, direction]);
    const service = services.filter(s => s.Direction === direction).at(0)!;
    const hyperlapse = hyperlapses.filter(h => h.Direction === direction).at(0);
    const start = (target?.Direction === direction
        ? timecodes[direction]?.find(s => s.code === target.BusStopCode)?.time?.[
            route.filter(stop => stop.BusStopCode === target.BusStopCode && stop.StopSequence <= target.StopSequence).length - 1
        ]
        : 0) ?? 0;
    const map = useMemo(
        () => ({ ...maps, features: maps.features.filter(f => String(f.properties?.direction) === String(direction)) }), [maps, direction]
    );
    const [stopStatuses, setStopStatuses] = useState<{ videoId: string; direction: number; statuses: StatusType[] } | null>(null);
    const statuses = stopStatuses?.videoId === hyperlapse?.videoId && stopStatuses?.direction === direction ? stopStatuses.statuses : [];

    const { iframe, send } = useYouTube(time => {
        if (!hyperlapse) return;
        let earliest = Infinity, next: number | null = null;
        const updated: StatusType[] = [];
        route.forEach((stop, index) => {
            const at = timecodes[direction]?.find(s => s.code === stop.BusStopCode)?.time?.[
                route.slice(0, index + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1
            ];
            updated.push(at !== undefined && at + 3 <= time ? "previous" : "later");
            if (at !== undefined && at + 3 > time && at < earliest) {
                [earliest, next] = [at, index];
            }
        });
        if (next !== null) updated[next] = time >= earliest ? "current" : "next";
        setStopStatuses(previous => previous?.videoId === hyperlapse.videoId && previous.direction === direction &&
            previous.statuses.length === updated.length && previous.statuses.every((status, index) => status === updated[index])
            ? previous : { videoId: hyperlapse.videoId, direction, statuses: updated });
    });

    const play = useCallback((_direction: number, start: number) => { send("seekTo", [start, true]); }, [send]);

    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: serviceNo }]}
                title={`Bus Service ${serviceNo}`}
                variant="h3"
                action={services.some(s => s.Direction === 2) && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Typography>Direction</Typography>
                        <Toggle
                            ariaLabel="Direction"
                            value={direction}
                            options={services.map(s => ({
                                value: s.Direction, label: s.Direction, ariaLabel: `Direction ${s.Direction} to ${s.DestinationName}`
                            }))}
                            onChange={value => {
                                setDirection(value);
                                setJourney(false);
                            }}
                        />
                    </Stack>
                )}
            >
                {[
                    { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                    { label: pack?.name, to: `/bus?view=package#${encodeURIComponent(`package-${pack?.name}`)}` },
                    { label: pack?.operator, to: `/bus?${new URLSearchParams({ view: "package", operator: pack?.operator ?? "" })}` }
                ].filter(({ label }) => Boolean(label)).map(({ label, to }) => (
                    <Chip key={label} label={label} component={RouterLink} to={to} clickable sx={{ borderRadius: 1, fontSize: "1rem" }} />
                ))}
            </Header>
            <Typography component="p" sx={{ mt: 1, color: "text.secondary", textAlign: { xs: "center", md: "left" } }}>{description}</Typography>
            <Box sx={{ mt: 1 }}><BusInfo service={service} /></Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <BusMap service={service} network={map} route={route} timecodes={timecodes} statuses={statuses} onPlay={play} />
                {hyperlapse && (
                    <Video id={hyperlapse.videoId} iframe={iframe} title={hyperlapse.title} published={hyperlapse.publishedAt} start={start} />
                )}
            </Stack>
            <Box sx={{ display: "flex", justifyContent: "center", mt: 1 }}>
                <Toggle
                    ariaLabel="Route view"
                    value={journey}
                    options={[{ value: false, label: "Route Information" }, { value: true, label: "Passenger Volumes" }]}
                    onChange={value => {
                        setJourney(value);
                        if (value) setVolume(`${serviceNo}-${direction}`);
                    }}
                />
            </Box>
            <Box sx={{ mt: 1 }}>
                {!journey && <BusStops target={target} route={route} service={service} timecodes={timecodes} handlePlay={play} statuses={statuses} />}
                <Box hidden={!journey}>{volume === `${serviceNo}-${direction}` && <BusVolume key={volume} route={route} />}</Box>
            </Box>
        </Container>
    );
}
