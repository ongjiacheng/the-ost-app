import { useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import ConnectionTable from "../components/ConnectionTable";
import Header from "../components/Header";
import StationCaplet from "../components/StationCaplet";
import StopCaplet from "../components/StopCaplet";
import Toggle from "../components/Toggle";
import StopMap from "../components/stop/StopMap";
import StopTimings from "../components/stop/StopTimings";
import { groupBusServices } from "../lib/bus";
import { expandRoadName, slugifyStation } from "../lib/format";
import { buildBusTracks } from "../lib/map";
import { fetchJson } from "../server/storage";

import type { Feature, FeatureCollection, LineString, Position } from "geojson";
import type { BusArrivalType, StopIndexType } from "../types";
import type { Route } from "./+types/stop_.$stop";

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Bus Stop Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.stop.code} ${loaderData.stop.name} | One Stop Transport` }];
}

export async function loader({ params }: Route.LoaderArgs) {
    if (!/^\d{5}$/.test(params.stop)) throw new Response("Bus stop not found", { status: 404 });
    const { nearby, roads, stations, routes, services, ...stop } = (await fetchJson<StopIndexType>(
        `stop/${params.stop}.json`, { error: "Failed to fetch bus stop" }
    ))!;
    if (stop.road) stop.road = expandRoadName(stop.road);
    const maps = new Map(await Promise.all(
        services.map(async service => [
            service, await fetchJson<FeatureCollection<LineString>>(`map/${service}.geojson`, { optional: true }),
        ] as const)
    ));
    const features: Feature[] = [{
        type: "Feature", geometry: { type: "Point", coordinates: stop.coordinates }, properties: { stop: stop.code, name: stop.name },
    }];
    const points = new Map<string, { name: string; coordinates: Position }>();
    for (const { name, points: list } of [...nearby, ...stations]) {
        for (const { code, coordinates } of list ?? []) if (!points.has(code)) points.set(code, { name, coordinates });
    }
    for (const [code, { name, coordinates }] of points) {
        const shared = [...points].filter(([, point]) => point.coordinates.join() === coordinates.join());
        features.push({
            type: "Feature", geometry: { type: "Point", coordinates },
            properties: {
                station: code, name, lineCode: code.slice(0, 2),
                offset: [0, (shared.findIndex(([id]) => id === code) - (shared.length - 1) / 2) * 24],
            },
        });
    }
    const [lng, lat] = stop.coordinates;
    for (const { service, direction, distance, origin, endpoint } of routes) {
        const lines = (maps.get(service)?.features ?? []).filter(feature => Number(feature.properties?.direction) === direction);
        const tracks = buildBusTracks(lines, endpoint ? [] : [{ lng, lat, distance }], origin);
        for (const [index, coordinates] of tracks.entries()) {
            features.push({
                type: "Feature", geometry: { type: "LineString", coordinates },
                properties: { service, name: `Bus ${service}`, beforeStop: endpoint ? endpoint === "end" : index === 0 },
            });
        }
    }
    return {
        stop, network: { type: "FeatureCollection" as const, features }, now: Date.now(), nearby,
        roads: roads.map(row => ({ ...row, services: groupBusServices(row.services) })),
        stations: stations.map(({ name, code, services: list }) => ({ name, code, services: groupBusServices(list) })),
    };
}

export default function Stop({ loaderData: { stop, network, now, nearby, roads, stations } }: Route.ComponentProps) {
    const [show, setShow] = useState(false), [live, setLive] = useState<Pick<BusArrivalType, "BusStopCode" | "Services">>();
    const services = live?.BusStopCode === stop.code ? live.Services : undefined;
    const href = (service: string) =>
        `/bus/${service}?stop=${stop.code}&visit=${(stop.schedules?.[service]?.findIndex(row => !row.hidden) ?? -1) + 1}`;
    return (
        <Container sx={{ pb: 2 }}>
            <Header breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: stop.code }]} title={stop.name} variant="h3">
                <StopCaplet code={stop.code} large />
                {stop.road && <Chip label={stop.road} sx={{ borderRadius: 1, fontSize: "1rem" }} />}
                {nearby.flatMap(row => row.exits.map(exit => (
                    <Chip
                        key={row.code + exit} clickable component={RouterLink} to={`/station/${slugifyStation(row.name)}`}
                        label={<><StationCaplet code={row.code} />{row.name} Exit {exit}</>}
                        sx={{
                            borderRadius: 1, fontSize: "1rem", height: "auto", minHeight: 32,
                            "& > .MuiChip-label": { display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", whiteSpace: "normal" },
                        }}
                    />
                )))}
            </Header>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    <StopMap stop={stop} network={network} services={services} />
                    <StopTimings key={stop.code} stop={stop} now={now} services={services} onRefresh={setLive} />
                </Stack>
                <Paper sx={{
                    flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75vh", md: "none" },
                    display: "flex", flexDirection: "column", overflow: "hidden",
                }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                        <Typography>Index to</Typography>
                        <Toggle
                            ariaLabel="Bus connection indexes" value={show} onChange={setShow}
                            options={[{ value: false, label: "Stations" }, { value: true, label: "Roads" }]}
                            sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                        />
                    </Stack>
                    <Box key={String(show)} tabIndex={0} sx={{ px: 1, overflow: "auto" }}>
                        {show
                            ? <ConnectionTable heading="Road" ariaLabel="Index To Roads" rows={roads} serviceHref={href} />
                            : <ConnectionTable heading="Train Station" ariaLabel="Index To Stations" rows={stations} serviceHref={href} />}
                    </Box>
                </Paper>
            </Stack>
        </Container>
    );
}
