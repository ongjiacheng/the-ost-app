import { useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import ConnectionTable from "../components/ConnectionTable";
import StationCaplet from "../components/StationCaplet";
import StopCaplet from "../components/StopCaplet";
import Toggle from "../components/Toggle";
import StopMap from "../components/stop/StopMap";
import StopTimings from "../components/stop/StopTimings";
import { expandRoadName, slugifyStation } from "../lib/format";
import { fetchJson } from "../server/storage";

import type { FeatureCollection, LineString, Position } from "geojson";
import type { BusArrivalType, StopIndexType } from "../types";
import type { Route } from "./+types/stop_.$stop";

export async function loader({ params }: Route.LoaderArgs) {
    if (!/^\d{5}$/.test(params.stop)) throw new Response("Bus stop not found", { status: 404 });
    const { nearby, roads, stations, routes, services, ...stop } = (await fetchJson<StopIndexType>(`stop/${params.stop}.json`, {
        error: "Failed to fetch bus stop",
    }))!;
    if (stop.road) stop.road = expandRoadName(stop.road);
    const network: FeatureCollection = { type: "FeatureCollection", features: [] };
    const maps = new Map(await Promise.all(services.map(async service => [
        service,
        await fetchJson<FeatureCollection<LineString>>(`map/${service}.geojson`, { optional: true }),
    ] as const)));
    network.features.push({
        type: "Feature",
        geometry: { type: "Point", coordinates: stop.coordinates },
        properties: { stop: stop.code, name: stop.name },
    });
    const byCode = new Map<string, { name: string; coordinates: Position }>();
    for (const { name, points } of [...nearby, ...stations]) {
        for (const { code, coordinates } of points ?? []) {
            if (!byCode.has(code)) byCode.set(code, { name, coordinates });
        }
    }
    for (const [code, { name, coordinates }] of byCode) {
        const shared = [...byCode].filter(([, point]) => point.coordinates.join() === coordinates.join());
        network.features.push({
            type: "Feature",
            geometry: { type: "Point", coordinates },
            properties: {
                station: code,
                name,
                lineCode: code.slice(0, 2),
                offset: [0, (shared.findIndex(([id]) => id === code) - (shared.length - 1) / 2) * 24],
            },
        });
    }
    const [longitude, latitude] = stop.coordinates;
    for (const { service, direction, distance: mileage, origin, endpoint } of routes) {
        const segments = (maps.get(service)?.features ?? [])
            .filter(feature => Number(feature.properties?.direction) === direction)
            .map(feature => feature.geometry.coordinates)
            .filter(points => points.length > 1);
        const target = mileage / 111.32;
        let distance = 0, best = Infinity, split = 0, point: number[] = [];
        let start = endpoint === "end" ? segments.length : 0;
        for (const [index, points] of segments.entries()) {
            const [x, y] = segments[index - 1]?.at(-1) ?? origin;
            const last = points.at(-1)!;
            if (Math.hypot(last[0] - x, last[1] - y) < Math.hypot(points[0][0] - x, points[0][1] - y)) points.reverse();
            if (endpoint) continue;
            for (let i = 1; i < points.length; i++) {
                const [lng, lat] = points[i - 1];
                const dx = points[i][0] - lng, dy = points[i][1] - lat;
                const len = Math.hypot(dx, dy);
                if (!len) continue;
                const t = Math.max(0, Math.min(1, ((longitude - lng) * dx + (latitude - lat) * dy) / len ** 2));
                const px = lng + t * dx, py = lat + t * dy;
                const score = Math.hypot(px - longitude, py - latitude) + Math.abs(distance + t * len - target) * 0.01;
                if (score < best) [best, start, split, point] = [score, index, i, [px, py]];
                distance += len;
            }
        }
        if (!endpoint && !split) continue;
        if (split) {
            const points = segments[start];
            segments.splice(start, 1, [...points.slice(0, split), point], [point, ...points.slice(split)]);
            start++;
        }
        for (const [index, coordinates] of segments.entries()) {
            network.features.push({
                type: "Feature",
                geometry: { type: "LineString", coordinates },
                properties: { service, name: `Bus ${service}`, beforeStop: index < start },
            });
        }
    }
    const grouped = new Map<string[], string[][]>();
    for (const row of [...roads, ...stations]) {
        const groups = new Map<string, string[]>();
        for (const service of new Set(row.services)) {
            const number = service.match(/^\d+/)?.[0] ?? service;
            if (!groups.has(number)) groups.set(number, []);
            groups.get(number)!.push(service);
        }
        grouped.set(row.services, [...groups.values()].map(group => group.sort()));
    }
    return {
        stop,
        network,
        now: Date.now(),
        nearby,
        roads: roads.map(row => ({ ...row, services: grouped.get(row.services)! })),
        stations: stations.map(({ name, code, services }) => ({ name, code, services: grouped.get(services)! })),
    };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Bus Stop Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.stop.code} ${loaderData.stop.name} | One Stop Transport` }];
}

export default function Stop({ loaderData: { stop, network, now, nearby, roads, stations } }: Route.ComponentProps) {
    const [show, setShow] = useState(false);
    const [live, setLive] = useState<Pick<BusArrivalType, "BusStopCode" | "Services">>();
    const services = live?.BusStopCode === stop.code ? live.Services : undefined;
    const href = (service: string) => `/bus/${service}?stop=${stop.code}&visit=${(stop.schedules?.[service]?.findIndex(row => !row.hidden) ?? -1) + 1}`;

    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/bus" underline="hover">Bus</Link>
                <Typography color="text.primary" aria-current="page">{stop.code}</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" } }}>
                <Typography component="h1" variant="h3">{stop.name}</Typography>
                <Stack direction="row" sx={{ flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    <StopCaplet code={stop.code} large />
                    {stop.road && <Chip label={stop.road} sx={{ borderRadius: 1, fontSize: "1rem" }} />}
                    {nearby.flatMap(row => row.exits.map(exit => (
                        <Chip
                            key={row.code + exit}
                            clickable
                            component={RouterLink}
                            to={`/station/${slugifyStation(row.name)}`}
                            label={
                                <>
                                    <StationCaplet code={row.code} />
                                    {row.name} Exit {exit}
                                </>
                            }
                            sx={{
                                borderRadius: 1,
                                fontSize: "1rem",
                                height: "auto",
                                minHeight: 32,
                                "& > .MuiChip-label": { display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", whiteSpace: "normal" },
                            }}
                        />
                    )))}
                </Stack>
            </Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    <StopMap stop={stop} network={network} services={services} />
                    <StopTimings key={stop.code} stop={stop} now={now} services={services} onRefresh={setLive} />
                </Stack>
                <Paper sx={{ flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75vh", md: "none" }, display: "flex", flexDirection: "column", overflow: "hidden" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                        <Typography>Index to</Typography>
                        <Toggle
                            ariaLabel="Bus connection indexes"
                            value={show}
                            options={[
                                { value: false, label: "Stations" },
                                { value: true, label: "Roads" },
                            ]}
                            onChange={setShow}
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
