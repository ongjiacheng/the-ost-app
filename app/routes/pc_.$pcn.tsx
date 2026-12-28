import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link as RouterLink, useLocation, useNavigate } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Card from "@mui/material/Card";
import CardMedia from "@mui/material/CardMedia";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import * as maplibre from "maplibre-gl";

import Toggle from "../components/Toggle";
import TrackMap from "../components/pc/TrackMap";
import TrackTable from "../components/pc/TrackTable";
import { useYouTube } from "../hooks/useYouTube";
import { fetchJson } from "../server/storage";

import type { FeatureCollection } from "geojson";
import type { PCTrackType, StatusType, ThemeColorsType } from "../types";
import type { Route } from "./+types/pc_.$pcn";

const pcMap: Record<string, ThemeColorsType> = {
    "Round Island Route": { light: "#E07172", dark: "#CD2E2E" },
    "Eastern Corridor": { light: "#C060A4", dark: "#860B76" },
    "Central Corridor": { light: "#4DC3FB", dark: "#0088D5" },
    "Rail Corridor": { light: "#C5C5C5", dark: "#454545" },
    "Coast to Coast Central Trail": { light: "#AF8655", dark: "#653F0C" },
    "Coast to Coast Southern Trail": { light: "#AF8655", dark: "#653F0C" },
    "Coast to Coast Northern Trail": { light: "#AF8655", dark: "#653F0C" },
    "Eastern Coastal Loop": { light: "#4EBABB", dark: "#007E7A" },
    "Central Urban Loop": { light: "#ED4DA0", dark: "#C30068" },
    "North Eastern Riverine Loop": { light: "#BD76C9", dark: "#8037A1" },
    "Northern Explorer Loop": { light: "#00B5AC", dark: "#007769" },
    "Western Adventure Loop": { light: "#6870B6", dark: "#162784" },
    "Southern Ridges Loop": { light: "#80C27A", dark: "#36892F" },
    "Bukit Timah - Rochor Green Corridor": { light: "#E96075", dark: "#D60035" },
};

export function meta({ loaderData }: Route.MetaArgs) {
    return [
        { title: `${loaderData.track.title.replace(/\bPC\b/g, "Park Connector")} | One Stop Transport` },
        { name: "description", content: loaderData.description },
    ];
}

export async function loader({ params }: Route.LoaderArgs) {
    const track = (await fetchJson<PCTrackType>(`bikethrough/${encodeURIComponent(params.pcn)}.json`, {
        notFound: "Park connector not found",
        error: "Failed to fetch park connector",
    }))!;
    const ids = [...new Set([
        ...track.labels.map(l => l.link?.id),
        ...track.direction.map(d => d.next?.id),
    ].filter((id): id is string => Boolean(id)))];
    const [fetched, network] = await Promise.all([
        Promise.all(ids.map(async id => {
            const pc = await fetchJson<PCTrackType>(`bikethrough/${encodeURIComponent(id)}.json`, { optional: true });
            return pc ? [id, pc] as const : null;
        })),
        fetchJson<FeatureCollection>("bikethrough.geojson", { error: "Failed to fetch park connector map" }),
    ]);
    const linked = Object.fromEntries(
        fetched.filter((entry): entry is NonNullable<typeof entry> => Boolean(entry)).map(([id, pc]) => [
            id,
            pc.direction.map(d => ({
                bound: d.bound,
                start: d.start.time,
                end: d.end.time,
                coordinates: d.tracks.map(p => p.coordinate),
            })),
        ])
    );

    const list = new Intl.ListFormat("en");
    const first = track.direction[0];
    const description = `${track.title} is a park connector`
        + (track.routes.names.length ? ` along the ${list.format(track.routes.names)}` : "")
        + (first ? ` connecting ${first.start.pc || first.start.road} and ${first.end.pc || first.end.road}` : "") + ".";

    return { track, linked, description, network: network! };
}

export default function ParkConnector({ loaderData: { track, linked, description, network } }: Route.ComponentProps) {
    const location = useLocation();
    const navigate = useNavigate();
    const state = location.state as { time?: number; autoplay?: boolean; position?: [number, number]; bound?: string } | null;
    const ended = useRef(false);
    const [selected, setSelected] = useState<{ key: string; bound: string } | null>(null);

    const bound = track.direction.find(d => {
        if (selected?.key === location.key) return d.bound === selected.bound;
        if (state?.bound) return d.bound === state.bound;
        return state?.time !== undefined && d.start.time <= state.time && state.time <= d.end.time;
    }) ?? track.direction[0];

    const time = useMemo(() => {
        if (selected?.key === location.key) return bound.start.time;
        if (state?.time !== undefined) return Math.min(Math.max(state.time, bound.start.time), bound.end.time);
        if (state?.position && bound.tracks.length) {
            const clicked = new maplibre.LngLat(...state.position);
            return Math.min(Math.max(bound.tracks.reduce((best, point) =>
                clicked.distanceTo(new maplibre.LngLat(...point.coordinate)) < clicked.distanceTo(new maplibre.LngLat(...best.coordinate)) ? point : best
            ).time, bound.start.time), bound.end.time);
        }
        return bound.start.time;
    }, [bound, state, selected, location.key]);

    const [playback, setPlayback] = useState<{ id: string; bound: string; time: number } | null>(null);
    const current = playback?.id === track.id && playback.bound === bound.bound ? playback.time : time;

    const labels = useMemo(() => {
        const visible = track.labels
            .filter(l => bound.start.time <= l.time && l.time <= bound.end.time)
            .map(l => ({ ...l, text: l.text.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim() }));
        return [...new Set(visible.map(l => l.time))].sort((a, b) => a - b).map(t => ({
            time: t,
            entries: visible.filter(l => l.time === t).sort((a, b) => a.text.localeCompare(b.text)),
        }));
    }, [track.labels, bound]);

    const adjacent = useMemo(() => {
        const set = new Set<(typeof linked)[string][number]>();
        if (bound.next) {
            const dir = linked[bound.next.id]?.find(d => d.start <= bound.next!.time && bound.next!.time <= d.end) ?? linked[bound.next.id]?.[0];
            if (dir) set.add(dir);
        }
        labels.forEach(row => row.entries.forEach(entry => {
            if (!entry.link) return;
            const dir = linked[entry.link.id]?.find(d => d.start <= entry.link!.time && entry.link!.time <= d.end);
            if (dir) set.add(dir);
        }));
        return [...set];
    }, [bound, labels, linked]);

    const statuses: StatusType[] = labels.map((label, i) =>
        current >= label.time
            ? i === labels.length - 1 || current < label.time + 4 ? "current" : "previous"
            : i === 0 || current >= labels[i - 1].time + 4 ? "next" : "later"
    );

    useEffect(() => {
        ended.current = false;
    }, [track.id, bound.bound]);

    const { iframe, send } = useYouTube((t, post) => {
        setPlayback({ id: track.id, bound: bound.bound, time: Math.min(Math.max(t, bound.start.time), bound.end.time) });
        if (t < bound.start.time) {
            post("seekTo", [bound.start.time, true]);
        } else if (t >= bound.end.time) {
            if (t > bound.end.time) post("seekTo", [bound.end.time, true]);
            post("pauseVideo");
            if (!ended.current && bound.next) {
                ended.current = true;
                navigate(`/pc/${encodeURIComponent(bound.next.id)}`, {
                    preventScrollReset: true,
                    state: { bound: bound.next.bound, time: bound.next.time, autoplay: true },
                });
            }
        }
    });

    const play = useCallback((seek: number) => {
        const target = Math.min(Math.max(seek, bound.start.time), bound.end.time);
        ended.current = false;
        setPlayback({ id: track.id, bound: bound.bound, time: target });
        send("seekTo", [target, true]);
        send("playVideo");
    }, [track.id, bound.bound, bound.start.time, bound.end.time, send]);

    const params = new URLSearchParams({
        rel: "0",
        playsinline: "1",
        enablejsapi: "1",
        mute: "1",
        start: String(time),
        ...(Boolean(state?.autoplay) && selected?.key !== location.key ? { autoplay: "1" } : {}),
    });

    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Breadcrumbs aria-label="Breadcrumb" maxItems={3}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/cycle" underline="hover">Cycle</Link>
                <Typography color="text.primary" aria-current="page">{track.title}</Typography>
            </Breadcrumbs>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", columnGap: 1 }}>
                <Typography component="h1" variant="h3" sx={{ textAlign: { xs: "center", md: "left" } }}>
                    {track.title}
                </Typography>
                <Stack direction="row" sx={{ width: "100%", order: { md: 1 }, flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    {track.routes.names.map(route => (
                        <Chip
                            key={route}
                            label={route}
                            sx={theme => ({
                                borderRadius: 1,
                                fontSize: "1rem",
                                bgcolor: pcMap[route]?.light ?? theme.palette.primary.main,
                                color: theme.palette.common.black,
                                ...theme.applyStyles("dark", {
                                    bgcolor: pcMap[route]?.dark ?? theme.palette.primary.main,
                                    color: theme.palette.common.white,
                                }),
                            })}
                        />
                    ))}
                </Stack>
                {track.direction.length > 1 && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: { xs: 1, md: 0 } }}>
                        <Toggle
                            ariaLabel="Direction"
                            value={bound.bound}
                            options={track.direction.map(d => ({ value: d.bound, label: d.bound }))}
                            onChange={value => {
                                setSelected({ key: location.key, bound: value });
                                play(track.direction.find(d => d.bound === value)!.start.time);
                            }}
                        />
                    </Stack>
                )}
            </Stack>
            <Typography component="p" sx={{ mt: 1, color: "text.secondary", textAlign: { xs: "center", sm: "left" } }}>
                {description}
            </Typography>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                {bound.tracks.length > 0 && (
                    <TrackMap
                        id={track.id}
                        network={network}
                        tracks={bound.tracks}
                        linked={adjacent}
                        onPlay={play}
                        current={bound.tracks.reduce((acc, p, i) => (p.time <= current ? i : acc), 0)}
                    />
                )}
                <Card key={`${track.id}-${bound.bound}`} sx={{ flex: { md: 1 }, minWidth: 0, width: "100%" }}>
                    <CardMedia
                        component="iframe"
                        ref={iframe}
                        title={track.title}
                        src={`https://www.youtube.com/embed/${encodeURIComponent(track.video_id)}?${params}`}
                        allow="autoplay; encrypted-media"
                        sx={{ aspectRatio: "16 / 9", border: 0 }}
                        allowFullScreen
                    />
                    {track.published_at && (
                        <Box sx={{ bgcolor: "action.selected", color: "text.secondary", textAlign: "center", p: 0.5 }}>
                            Updated {new Date(track.published_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                        </Box>
                    )}
                </Card>
            </Stack>
            <Box sx={{ mt: 1 }}>
                <TrackTable labels={labels} onPlay={play} statuses={statuses} />
            </Box>
        </Container>
    );
}
