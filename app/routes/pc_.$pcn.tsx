import PlayCircleIcon from "@mui/icons-material/PlayCircle";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Card from "@mui/material/Card";
import CardMedia from "@mui/material/CardMedia";
import Chip from "@mui/material/Chip";
import Container from "@mui/material/Container";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";
import { useColorScheme, useTheme } from "@mui/material/styles";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Link as RouterLink, useLoaderData, useLocation, useNavigate } from "react-router";

import * as maplibre from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import type { Route } from "./+types/pc_.$pcn";
import type { PCTrack, StatusType } from "../types";
import type { FeatureCollection } from "geojson";
import { lineMap, parkConnectorMap } from "../types";
import trainStations from "../assets/stations.json";

export function meta({ loaderData }: Route.MetaArgs) {
    return [
        { title: `${loaderData.track.title.replace(/\bPC\b/g, "Park Connector")} | One Stop Transport` },
        { name: "description", content: loaderData.description }
    ];
}

export async function loader({ params }: Route.LoaderArgs) {
    const response = await fetch(`https://storage.googleapis.com/the-ost-app/bikethrough/${encodeURIComponent(params.pcn)}.json`);
    if (!response.ok) {
        throw new Response(response.status === 404 ? "Park connector not found" : "Failed to fetch park connector", { status: response.status });
    }

    const track = await response.json() as PCTrack;
    const linkedIds = [...new Set([
        ...track.labels.map(l => l.link?.id),
        ...track.direction.map(d => d.next?.id)
    ].filter((id): id is string => Boolean(id)))];
    const fetched = (await Promise.all(
        linkedIds.map(async id => {
            const pc = await fetch(`https://storage.googleapis.com/the-ost-app/bikethrough/${encodeURIComponent(id)}.json`)
                .then(r => r.ok ? r.json() as Promise<PCTrack> : null)
                .catch(() => null);
            return pc ? [id, pc] as const : null;
        })
    )).filter((entry): entry is NonNullable<typeof entry> => Boolean(entry));
    const linked = Object.fromEntries(
        fetched.map(([id, pc]) => [id, pc.direction.map(d => ({
            bound: d.bound,
            start: d.start.time,
            end: d.end.time,
            coordinates: d.tracks.map(p => p.coordinate)
        }))])
    );

    const list = new Intl.ListFormat("en");
    const first = track.direction[0];
    const part1 = `${track.title} is a park connector`
        + (track.routes.names.length ? ` along the ${list.format(track.routes.names)}` : "")
        + (first ? ` connecting ${first.start.pc || first.start.road} and ${first.end.pc || first.end.road}` : "");
    const connections = list.format([...new Set(fetched.map(([, pc]) => pc.title))].filter(t => t !== first?.start.pc && t !== first?.end.pc).slice(0, 5));
    const part2 = connections ? `, linking to ${connections}` : "";
    const distance = (first?.tracks ?? []).reduce((sum, p, i, arr) =>
        i ? sum + new maplibre.LngLat(...arr[i - 1].coordinate).distanceTo(new maplibre.LngLat(...p.coordinate)) / 1000 : 0, 0);
    const part3 = distance > 0 ? `, covering ${distance.toFixed(1)} kilometres.` : ".";

    const network = await fetch("https://storage.googleapis.com/the-ost-app/bikethrough.geojson").then(response => {
        if (!response.ok) throw new Response("Failed to fetch park connector map", { status: response.status });
        return response.json() as Promise<FeatureCollection>;
    });
    return { track, linked, part1, part2, part3, description: part1 + part2 + part3, network };
}

maplibre.setWorkerUrl(workerUrl);

function ParkConnectorMap({ tracks, linked, handlePlay, currentIndex, id }: {
    id: string,
    tracks: PCTrack["direction"][number]["tracks"],
    linked: { coordinates: [number, number][] }[],
    handlePlay: (start: number) => void,
    currentIndex: number
}) {
    const { network } = useLoaderData<typeof loader>();
    const container = useRef<HTMLDivElement>(null);
    const mapRef = useRef<maplibre.Map | null>(null);
    const [map, setMap] = useState<maplibre.Map | null>(null);
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;
    const highlight = useEffectEvent((map: maplibre.Map) => {
        if (!map.getLayer("current-point")) return;
        map.setFilter("current-point", ["==", ["id"], currentIndex]);
    });

    useEffect(() => {
        if (!colorMode || !tracks.length) return;
        const bounds = new maplibre.LngLatBounds();
        tracks.forEach(point => bounds.extend(point.coordinate));
        const instance = new maplibre.Map({
            container: container.current!,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`,
            bounds,
            fitBoundsOptions: { padding: 20 },
            attributionControl: false
        });
        mapRef.current = instance;
        instance.addControl(new maplibre.AttributionControl({ compact: true }));
        instance.addControl(new maplibre.ScaleControl(), "top-right");
        instance.addControl(new maplibre.NavigationControl({ showZoom: false }), "top-right");
        instance.addControl(new maplibre.GeolocateControl({ positionOptions: { enableHighAccuracy: true }, trackUserLocation: true }), "top-right");
        instance.addControl(new maplibre.FullscreenControl({ container: container.current! }), "top-right");
        instance.once("load", () => {
            if (mapRef.current === instance) setMap(instance);
        });
        return () => {
            mapRef.current = null;
            instance.remove();
        };
    }, [tracks, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map || !colorMode) return;
        const color = palette.primary.main;
        map.addSource("network", {
            type: "geojson",
            data: network
        });
        map.addLayer({
            id: "network", type: "line", source: "network",
            filter: ["!=", ["get", "id"], id],
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": color, "line-width": 3, "line-opacity": 0.1 }
        });
        map.addSource("linked", {
            type: "geojson",
            data: {
                type: "FeatureCollection",
                features: linked.map(({ coordinates }) => ({
                    type: "Feature" as const,
                    properties: {},
                    geometry: { type: "LineString" as const, coordinates }
                }))
            }
        });
        map.addLayer({ id: "linked", type: "line", source: "linked", paint: { "line-color": palette.primary.main, "line-width": 4, "line-opacity": 0.25 } });
        map.addSource("route", {
            type: "geojson",
            data: {
                type: "Feature",
                properties: {},
                geometry: {
                    type: "LineString",
                    coordinates: tracks.map(point => point.coordinate)
                }
            }
        });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": palette.primary.main, "line-width": 5 } });
        const features = tracks.map((point, index) => ({
            type: "Feature" as const,
            id: index,
            properties: { time: point.time },
            geometry: { type: "Point" as const, coordinates: point.coordinate }
        }));
        map.addSource("points", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
            id: "current-point", type: "circle", source: "points", filter: ["==", ["id"], -1],
            paint: { "circle-color": palette.secondary.main, "circle-radius": 7, "circle-stroke-width": 1, "circle-stroke-color": "#FFFFFF" }
        });
        map.addLayer({
            id: "points", type: "circle", source: "points",
            paint: {
                "circle-color": palette.common[colorMode === "dark" ? "white" : "black"],
                "circle-radius": ["case", ["boolean", ["feature-state", "hover"], false], 9, 6],
                "circle-opacity": ["case", ["boolean", ["feature-state", "hover"], false], 1, 0]
            }
        });
        highlight(map);
        return () => {
            if (mapRef.current !== map) return;
            ["points", "current-point", "route", "linked", "network"].forEach(id => map.removeLayer(id));
            ["points", "route", "linked", "network"].forEach(id => map.removeSource(id));
        };
    }, [map, tracks, linked, palette, colorMode, id, network]);

    useEffect(() => {
        if (!map || mapRef.current !== map) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        let hoveredPoint: string | number | undefined;
        const click = (event: maplibre.MapLayerMouseEvent) => {
            const time = event.features?.[0]?.properties?.time;
            if (typeof time === "number") handlePlay(time);
        };
        const mousemove = (event: maplibre.MapLayerMouseEvent) => {
            const point = event.features?.[0];
            if (!point?.properties || point.id === undefined || hoveredPoint === point.id) return;
            if (hoveredPoint !== undefined) map.setFeatureState({ source: "points", id: hoveredPoint }, { hover: false });
            hoveredPoint = point.id;
            map.setFeatureState({ source: "points", id: hoveredPoint }, { hover: true });
            const time = Number(point.properties.time);
            const content = document.createElement("div");
            content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";
            content.textContent = `${Math.floor(time / 60)}:${String(Math.floor(time) % 60).padStart(2, "0")}`;
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
            map.getCanvas().style.cursor = "pointer";
        };
        const mouseleave = () => {
            if (hoveredPoint !== undefined) map.setFeatureState({ source: "points", id: hoveredPoint }, { hover: false });
            hoveredPoint = undefined;
            popup.remove();
            map.getCanvas().style.cursor = "";
        };
        map.on("click", "points", click);
        map.on("mousemove", "points", mousemove);
        map.on("mouseleave", "points", mouseleave);
        return () => {
            popup.remove();
            if (mapRef.current !== map) return;
            map.off("click", "points", click);
            map.off("mousemove", "points", mousemove);
            map.off("mouseleave", "points", mouseleave);
            if (hoveredPoint !== undefined && map.getSource("points")) map.setFeatureState({ source: "points", id: hoveredPoint }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, handlePlay]);

    useEffect(() => {
        if (map && mapRef.current === map) highlight(map);
    }, [map, currentIndex]);

    return (
        <Paper ref={container} sx={{ flex: { md: 1 }, minWidth: 0, width: "100%", aspectRatio: { xs: "16 / 9", md: "auto" } }} />
    );
}

function ParkConnectorVideo({ title, videoId, publishedAt, start, autoplay, iframe }: {
    title: string,
    videoId: string,
    publishedAt?: string,
    start: number,
    autoplay: boolean,
    iframe: React.RefObject<HTMLIFrameElement | null>
}) {
    const params = new URLSearchParams({
        rel: "0",
        playsinline: "1",
        enablejsapi: "1",
        mute: "1",
        start: String(start),
        ...(autoplay ? { autoplay: "1" } : {})
    });
    return (
        <Card sx={{ flex: { md: 1 }, minWidth: 0, width: "100%" }}>
            <CardMedia
                component="iframe"
                ref={iframe}
                title={title}
                src={`https://www.youtube.com/embed/${encodeURIComponent(videoId)}?${params}`}
                allow="autoplay; encrypted-media"
                sx={{ aspectRatio: "16 / 9", border: 0 }}
                allowFullScreen
            />
            {publishedAt && (
                <Box sx={{ bgcolor: "action.selected", color: "text.secondary", textAlign: "center", p: 0.5 }}>
                    Updated {new Date(publishedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                </Box>
            )}
        </Card>
    );
}

function ParkConnectorLabels({ labels, handlePlay, statuses }: {
    labels: { time: number; entries: PCTrack["labels"] }[],
    handlePlay: (start: number) => void,
    statuses: StatusType[]
}) {
    const container = useRef<HTMLDivElement>(null);
    const activeRow = useRef<HTMLTableRowElement>(null);
    const activeIndex = statuses.findIndex(status => status === "current" || status === "next");

    useEffect(() => {
        if (!container.current) return;
        if (!activeRow.current) {
            container.current.scrollTop = 0;
        } else {
            container.current.scrollTop += activeRow.current.getBoundingClientRect().top - container.current.getBoundingClientRect().top;
        }
    }, [activeIndex, labels]);

    return (
        <TableContainer component={Paper} ref={container} tabIndex={0} role="region" sx={{ maxHeight: "80vh", scrollBehavior: "smooth", mb: 1, bgcolor: "action.hover" }}>
            <Table>
                <TableHead>
                    <TableRow>
                        <TableCell></TableCell>
                        <TableCell align="center">Time</TableCell>
                        <TableCell align="left">Connections</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {labels.map((row, index) => (
                        <TableRow key={row.time} ref={index === activeIndex ? activeRow : undefined} sx={theme => ({
                            backgroundColor: { current: "secondary.light", next: "primary.light", previous: undefined, later: undefined }[statuses[index] ?? "later"],
                            ...theme.applyStyles("dark", {
                                backgroundColor: { current: "secondary.dark", next: "primary.dark", previous: undefined, later: undefined }[statuses[index] ?? "later"]
                            })
                        })}>
                            <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                                <IconButton aria-label="Play video" size="small" onClick={() => handlePlay(row.time)}>
                                    <PlayCircleIcon />
                                </IconButton>
                            </TableCell>
                            <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>{`${Math.floor(row.time / 60)}:${String(Math.floor(row.time) % 60).padStart(2, "0")}`}</TableCell>
                            <TableCell align="left">
                                {row.entries.map(entry => ({ ...entry, station: trainStations.flatMap(line => line.stations).find(station => station.code.split(/\s+/).some(code => entry.text.split(/\W+/).includes(code))) })).map(entry => (
                                    <Box key={entry.text}>
                                        {entry.station ? (
                                            <Link component={RouterLink} to={`/station/${entry.station.english.toLowerCase().replaceAll(" ", "-")}`} underline="hover">
                                                {entry.text.split(/\b([A-Z]{1,3}\d+|STC|PTC|CG)\b/g).map((text, index) => (
                                                    <Box component="span" key={index} sx={{ color: lineMap[text.slice(0, 2)] ? `light-dark(${lineMap[text.slice(0, 2)].light}, ${lineMap[text.slice(0, 2)].dark})` : "inherit" }}>{text}</Box>
                                                ))}
                                            </Link>
                                        ) : entry.link ? (
                                            <Link component={RouterLink} to={`/pc/${encodeURIComponent(entry.link.id)}`} state={{ time: entry.link.time, autoplay: true }} underline="hover">
                                                {entry.text}
                                            </Link>
                                        ) : entry.text}
                                    </Box>
                                ))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80vh" }} />
        </TableContainer>
    );
}

export default function ParkConnector({ loaderData: { track, linked, part1, part2, part3 } }: Route.ComponentProps) {
    const { palette } = useTheme();
    const location = useLocation();
    const navigate = useNavigate();
    const navState = location.state as { time?: number; autoplay?: boolean; position?: [number, number]; bound?: string } | null;
    const iframe = useRef<HTMLIFrameElement>(null);
    const handledEnd = useRef(false);
    const [selected, setSelected] = useState<{ key: string; bound: string } | null>(null);

    const bound = track.direction.find(d => {
        if (selected?.key === location.key) return d.bound === selected.bound;
        else if (navState?.bound) return d.bound === navState.bound;
        return navState?.time !== undefined && d.start.time <= navState.time && navState.time <= d.end.time;
    }) ?? track.direction[0];
    const time = useMemo(() => {
        if (selected?.key === location.key) return bound.start.time;
        else if (navState?.time !== undefined) return Math.min(Math.max(navState.time, bound.start.time), bound.end.time);
        else if (navState?.position && bound.tracks.length) {
            const clicked = new maplibre.LngLat(...navState.position);
            return Math.min(Math.max(bound.tracks.reduce((best, point) =>
                clicked.distanceTo(new maplibre.LngLat(...point.coordinate)) <
                    clicked.distanceTo(new maplibre.LngLat(...best.coordinate))
                    ? point
                    : best
            ).time, bound.start.time), bound.end.time);
        }
        return bound.start.time;
    }, [bound, navState, selected, location.key]);

    const [playback, setPlayback] = useState<{ id: string; bound: string; time: number } | null>(null);
    const current = playback?.id === track.id && playback.bound === bound.bound ? playback.time : time;
    const labels = useMemo(() => {
        const visible = track.labels
            .filter(l => bound.start.time <= l.time && l.time <= bound.end.time)
            .map(l => ({ ...l, text: l.text.replace(/\[[^\]]*\]/g, "").replace(/\s+/g, " ").trim() }));
        return [...new Set(visible.map(l => l.time))].sort((a, b) => a - b).map(time => ({
            time,
            entries: visible.filter(l => l.time === time).sort((a, b) => a.text.localeCompare(b.text))
        }));
    }, [track.labels, bound]);
    const linkedTracks = useMemo(() => {
        const lines = new Set<(typeof linked)[string][number]>();
        if (bound.next) {
            const direction = linked[bound.next.id]?.find(d => d.start <= bound.next!.time && bound.next!.time <= d.end) ?? linked[bound.next.id]?.[0];
            if (direction) lines.add(direction);
        }
        labels.forEach(row => row.entries.forEach(entry => {
            if (!entry.link) return;
            const dir = linked[entry.link.id]?.find(d => d.start <= entry.link!.time && entry.link!.time <= d.end);
            if (dir) lines.add(dir);
        }));
        return [...lines];
    }, [bound, labels, linked]);

    const statuses: StatusType[] = labels.map((label, index) =>
        current >= label.time
            ? index === labels.length - 1 || current < label.time + 4 ? "current" : "previous"
            : index === 0 || current >= labels[index - 1].time + 4 ? "next" : "later"
    );

    useEffect(() => {
        handledEnd.current = false;
    }, [track.id, bound.bound]);

    const handlePlay = useCallback((seek: number) => {
        const target = iframe.current?.contentWindow;
        if (!target) return;
        seek = Math.min(Math.max(seek, bound.start.time), bound.end.time);
        handledEnd.current = false;
        setPlayback({ id: track.id, bound: bound.bound, time: seek });
        const send = (func: string, args: unknown[] = []) =>
            target.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube.com");
        send("seekTo", [seek, true]);
        send("playVideo");
    }, [track.id, bound.bound, bound.start.time, bound.end.time]);

    useEffect(() => {
        const listen = window.setInterval(() => iframe.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening" }), "https://www.youtube.com"), 1000);
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== "https://www.youtube.com" || event.source !== iframe.current?.contentWindow || typeof event.data !== "string" || !event.data.trimStart().startsWith("{")) return;
            const { event: type, info }: { event?: string, info?: { currentTime?: unknown } } = JSON.parse(event.data);
            const time = info?.currentTime;
            if (type !== "infoDelivery" || typeof time !== "number" || !Number.isFinite(time)) return;
            const send = (func: string, args: unknown[] = []) =>
                iframe.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube.com");
            setPlayback({ id: track.id, bound: bound.bound, time: Math.min(Math.max(time, bound.start.time), bound.end.time) });
            if (time < bound.start.time) {
                send("seekTo", [bound.start.time, true]);
            } else if (time >= bound.end.time) {
                if (time > bound.end.time) send("seekTo", [bound.end.time, true]);
                send("pauseVideo");
                if (!handledEnd.current && bound.next) {
                    handledEnd.current = true;
                    navigate(`/pc/${encodeURIComponent(bound.next.id)}`, {
                        preventScrollReset: true,
                        state: { bound: bound.next.bound, time: bound.next.time, autoplay: true }
                    });
                }
            }
        };
        window.addEventListener("message", onMessage);
        return () => {
            window.clearInterval(listen);
            window.removeEventListener("message", onMessage);
        };
    }, [track.id, bound, navigate]);

    return (
        <Container sx={{ textAlign: { xs: "center", md: "left" } }}>
            <Breadcrumbs aria-label="Breadcrumb" maxItems={3}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/cycle" underline="hover">Cycle</Link>
                <Typography color="text.primary" aria-current="page">{track.title}</Typography>
            </Breadcrumbs>
            <Typography component="h1" variant="h3" sx={{ textAlign: { xs: "center", md: "left" } }}>
                {track.title}
            </Typography>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", gap: 1 }}>
                <Stack direction="row" sx={{ flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    {track.routes.names.map(route => (
                        <Chip key={route} label={route} sx={theme => ({
                            borderRadius: 1, fontSize: "1rem",
                            bgcolor: parkConnectorMap[route]?.light ?? theme.palette.primary.main,
                            color: theme.palette.common.black,
                            ...theme.applyStyles("dark", {
                                bgcolor: parkConnectorMap[route]?.dark ?? theme.palette.primary.main,
                                color: theme.palette.common.white
                            })
                        })} />
                    ))}
                </Stack>
                {track.direction.length > 1 && (
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                        <ToggleButtonGroup aria-label="Direction" sx={{ border: 1, borderColor: "divider", borderRadius: 6, p: 0.5 }} value={bound.bound} size="small" exclusive onChange={(_, value) => {
                            if (value) {
                                setSelected({ key: location.key, bound: value });
                                handlePlay(track.direction.find(d => d.bound === value)!.start.time);
                            }
                        }}>
                            {track.direction.map(d => (
                                <ToggleButton key={d.bound} value={d.bound} style={{
                                    border: 0, borderRadius: 20,
                                    backgroundColor: d.bound === bound.bound ? palette.primary.main : undefined
                                }}>{d.bound}</ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    </Stack>
                )}
            </Stack>
            <Typography component="p" sx={{ my: 1, color: "text.secondary", textAlign: { xs: "center", sm: "left" } }}>
                {part1}
                <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>.</Box>
                <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>{part2}{part3}</Box>
            </Typography>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, my: 1 }}>
                {bound.tracks.length > 0 && (
                    <ParkConnectorMap
                        id={track.id}
                        tracks={bound.tracks}
                        linked={linkedTracks}
                        handlePlay={handlePlay}
                        currentIndex={bound.tracks.reduce((acc, p, i) => (p.time <= current ? i : acc), 0)}
                    />
                )}
                <ParkConnectorVideo
                    key={`${track.id}-${bound.bound}`}
                    title={track.title}
                    videoId={track.video_id}
                    publishedAt={track.published_at}
                    start={time}
                    autoplay={Boolean(navState?.autoplay) && selected?.key !== location.key}
                    iframe={iframe}
                />
            </Stack>
            <Box sx={{ my: 1 }}>
                <ParkConnectorLabels
                    labels={labels}
                    handlePlay={handlePlay}
                    statuses={statuses}
                />
            </Box>
        </Container>
    );
}
