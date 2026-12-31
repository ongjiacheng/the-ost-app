import { useCallback, useEffect, useMemo, useState } from "react";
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
import { useVolumeData } from "../hooks/useVolumeData";
import { useYouTube } from "../hooks/useYouTube";
import { estimateBusDuration } from "../lib/bus";
import { loadCache, setCache } from "../lib/cache";
import { buildBusTracks } from "../lib/map";
import { getDayType } from "../lib/time";
import { buildBusVolumes } from "../lib/volume";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, LineString } from "geojson";
import type { BusRouteType, HyperlapseType, StatusType, TimecodeType } from "../types";
import type { Route } from "./+types/bus_.$bus";

export function meta({ loaderData, location }: Route.MetaArgs) {
    const dir = Number(new URLSearchParams(location.search).get("direction"));
    return [
        { title: [loaderData.pack?.operator, loaderData.category, `Bus Service ${loaderData.code} | One Stop Transport`].filter(Boolean).join(" ") },
        { name: "description", content: loaderData.descriptions[dir] ?? loaderData.description },
    ];
}

export async function loader({ params }: Route.LoaderArgs) {
    const code = params.bus;
    const [bus, hyperlapses, maps, timecodes] = await Promise.all([
        fetchJson<BusRouteType>(`bus/${code}.json`, { error: "Failed to fetch bus service.", optional: true })
            .then(data => data ?? { stops: [], services: [] }),
        fetchJson<HyperlapseType[]>(`hyperlapse/${code}.json`, { optional: true }).then(data => data ?? []),
        fetchJson<FeatureCollection<LineString>>(`map/${code}.geojson`, { optional: true })
            .then(data => data ?? { type: "FeatureCollection" as const, features: [] }),
        Promise.all([1, 2].map(direction =>
            fetchJson<TimecodeType[]>(`timecodes/${code}_${direction}.json`, { optional: true })
        )).then(data => Object.fromEntries(data.flatMap((list, index) => list ? [[index + 1, list]] : []))),
    ]);
    const { stops: routes, services } = bus;
    const pack = busPackage.find(item => item.services.flat().includes(code));
    const category = busType.find(type => type.services.flat().includes(code))?.type;
    const base = [pack?.operator, category, "Bus Service", code].filter(Boolean).join(" ");
    const descriptions: Record<number, string> = Object.fromEntries(services.map(item => {
        const stops = routes.filter(s => s.Direction === item.Direction).sort((a, b) => a.StopSequence - b.StopSequence);
        const distance = stops.length ? Number((stops.at(-1)!.Distance - stops[0].Distance).toFixed(1)) : 0;
        const duration = stops.length ? Math.max(5, Math.round(estimateBusDuration(stops.length, distance) / 5) * 5) : 0;
        return [
            item.Direction,
            base
                + (item.OriginName && (item.LoopDesc || item.DestinationName)
                    ? ` connects ${item.OriginName} with ${item.LoopDesc || item.DestinationName}${item.LoopDesc ? " in a loop" : ""}`
                    : " operates in Singapore")
                + (stops.length ? `, covering ${stops.length} stops and ${distance} km in about ${duration} mins.` : "."),
        ];
    }));
    const description = descriptions[1] ?? descriptions[services[0]?.Direction] ?? `${base} operates in Singapore.`;
    return { code, pack, category, description, descriptions, now: Date.now(), routes, services, hyperlapses, maps, timecodes };
}

export function clientLoader({ params, serverLoader }: Route.ClientLoaderArgs) { return loadCache(`bus:${params.bus}`, serverLoader); }

export default function Bus({ loaderData }: Route.ComponentProps) {
    const { code, pack, category, description, descriptions, now, routes, services, hyperlapses, maps, timecodes } = loaderData;
    useEffect(() => { setCache(`bus:${code}`, loaderData); }, [code, loaderData]);
    const type = busType.find(item => item.services.flat().includes(code))?.name;
    const [params] = useSearchParams();
    const target = routes.filter(stop => stop.BusStopCode === params.get("stop"))[Math.max(0, Number(params.get("visit") || 1) - 1)];
    const [direction, setDirection] = useState(() => {
        if (target?.Direction) return target.Direction;
        const param = services.find(item => item.Direction === Number(params.get("direction")))?.Direction;
        if (param) return param;
        const prefix = getDayType(now, 3), day = new Date(now + 5 * 3_600_000), mins = day.getUTCHours() * 60 + day.getUTCMinutes();
        const active = (dir: number) => routes.some(stop => {
            if (stop.Direction !== dir) return false;
            const a = stop[`${prefix}_FirstBus`], b = stop[`${prefix}_LastBus`];
            if (!/^([01]\d|2[0-3])[0-5]\d$/.test(a) || !/^([01]\d|2[0-3])[0-5]\d$/.test(b)) return false;
            const first = ((+a.slice(0, 2) + 21) % 24) * 60 + +a.slice(2), last = ((+b.slice(0, 2) + 21) % 24) * 60 + +b.slice(2);
            return first <= last ? mins >= first && mins <= last : mins >= first || mins <= last;
        });
        return !active(1) && active(2) ? 2 : 1;
    });
    const [journey, setJourney] = useState(false);
    const route = useMemo(() => routes.filter(stop => stop.Direction === direction), [routes, direction]);
    const service = services.find(item => item.Direction === direction)!, hyperlapse = hyperlapses.find(item => item.Direction === direction);
    const start = (target?.Direction === direction
        ? timecodes[direction]?.find(item => item.code === target.BusStopCode)?.time?.[
            route.filter(stop => stop.BusStopCode === target.BusStopCode && stop.StopSequence <= target.StopSequence).length - 1
        ] : 0) ?? 0;
    const map = useMemo(
        () => ({ ...maps, features: maps.features.filter(feature => String(feature.properties?.direction) === String(direction)) }),
        [maps, direction]
    );
    const paths = useMemo(
        () => buildBusTracks(map.features, route.map(stop => ({ lng: stop.Longitude, lat: stop.Latitude, distance: stop.Distance }))),
        [map, route]
    );
    const origins = useMemo(() => route.slice(0, -1).map(stop => ({ code: stop.BusStopCode })), [route]);
    const dests = useMemo(() => route.slice(1).map(stop => ({ code: stop.BusStopCode })), [route]);
    const volume = useVolumeData({ active: journey, mode: "bus", origins, dests, service: code, direction });
    const overlay = useMemo(() => journey && volume.data ? buildBusVolumes(
        route, paths, volume.data, { weekday: volume.weekday, day: volume.day, hour: volume.hour, days: volume.days },
        typeof volume.selected === "number" ? volume.selected : null, volume.flow,
        volume.estimated && Array.isArray(volume.capacity) ? volume.capacity : undefined
    ) : null, [
        journey, paths, route, volume.capacity, volume.data, volume.day, volume.days,
        volume.estimated, volume.flow, volume.hour, volume.selected, volume.weekday,
    ]);

    const [state, setState] = useState<{ videoId: string; direction: number; statuses: StatusType[] } | null>(null);
    const statuses = state?.videoId === hyperlapse?.videoId && state?.direction === direction ? state.statuses : [];
    const { iframe, send } = useYouTube(time => {
        if (!hyperlapse) return;
        let earliest = Infinity, next: number | null = null;
        const updated: StatusType[] = [];
        route.forEach((stop, index) => {
            const at = timecodes[direction]?.find(item => item.code === stop.BusStopCode)?.time?.[
                route.slice(0, index + 1).filter(item => item.BusStopCode === stop.BusStopCode).length - 1
            ];
            updated.push(at !== undefined && at + 3 <= time ? "previous" : "later");
            if (at !== undefined && at + 3 > time && at < earliest) [earliest, next] = [at, index];
        });
        if (next !== null) updated[next] = time >= earliest ? "current" : "next";
        setState(previous => previous?.videoId === hyperlapse.videoId && previous.direction === direction &&
            previous.statuses.length === updated.length && previous.statuses.every((status, index) => status === updated[index])
            ? previous : { videoId: hyperlapse.videoId, direction, statuses: updated });
    });
    const play = useCallback((_direction: number, seek: number) => { send("seekTo", [seek, true]); }, [send]);

    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: code }]}
                title={`Bus Service ${code}`} variant="h3"
                action={services.some(item => item.Direction === 2) && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <Typography>Direction</Typography>
                        <Toggle
                            ariaLabel="Direction" value={direction}
                            options={services.map(item => ({
                                value: item.Direction, label: item.Direction, ariaLabel: `Direction ${item.Direction} to ${item.DestinationName}`,
                            }))}
                            onChange={value => { setDirection(value); setJourney(false); volume.setSelected(null); }}
                        />
                    </Stack>
                )}
            >
                {[
                    { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${type}`)}` },
                    { label: pack?.name, to: `/bus?view=package#${encodeURIComponent(`package-${pack?.name}`)}` },
                    { label: pack?.operator, to: `/bus?${new URLSearchParams({ view: "package", operator: pack?.operator ?? "" })}` },
                ].filter(({ label }) => Boolean(label)).map(({ label, to }) => (
                    <Chip key={label} label={label} component={RouterLink} to={to} clickable sx={{ borderRadius: 1, fontSize: "1rem" }} />
                ))}
            </Header>
            <Typography component="p" sx={{ mt: 1, color: "text.secondary", textAlign: { xs: "center", md: "left" } }}>
                {descriptions[direction] ?? description}
            </Typography>
            <Box sx={{ mt: 1 }}><BusInfo service={service} /></Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <BusMap
                    service={service} network={map} route={route} timecodes={timecodes} statuses={statuses} onPlay={play}
                    volume={overlay} onSelect={volume.setSelected} onFlow={volume.setFlow}
                />
                {hyperlapse && !journey && (
                    <Video id={hyperlapse.videoId} iframe={iframe} title={hyperlapse.title} published={hyperlapse.publishedAt} start={start} />
                )}
            </Stack>
            <Box sx={{ display: "flex", justifyContent: "center", mt: 1 }}>
                <Toggle
                    ariaLabel="Route view" value={journey}
                    options={[{ value: false, label: "Route Information" }, { value: true, label: "Passenger Volume" }]}
                    onChange={value => { setJourney(value); if (!value) volume.setSelected(null); }}
                />
            </Box>
            <Box sx={{ mt: 1 }}>
                {!journey && <BusStops target={target} route={route} timecodes={timecodes} onPlay={play} statuses={statuses} />}
                {journey && <BusVolume route={route} state={volume} />}
            </Box>
        </Container>
    );
}
