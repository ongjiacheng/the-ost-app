import "maplibre-gl/dist/maplibre-gl.css";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Card from "@mui/material/Card";
import CardMedia from "@mui/material/CardMedia";
import Chip from "@mui/material/Chip";
import Collapse from "@mui/material/Collapse";
import Container from "@mui/material/Container";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import InputLabel from "@mui/material/InputLabel";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import { useColorScheme, useTheme } from "@mui/material/styles";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Typography from "@mui/material/Typography";

import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import KeyboardArrowUpIcon from "@mui/icons-material/KeyboardArrowUp";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";
import SyncIcon from "@mui/icons-material/Sync";

import * as maplibre from "maplibre-gl";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";

import busPackage from "../assets/bus_package.json";
import busType from "../assets/bus_type.json";

import { holidays, lineMap, occupancyMap, operatorMap, storageUrl, typeMap } from "../constants";

import type { FeatureCollection, LineString } from "geojson";
import type { BusArrivalType, BusRouteType, BusServiceType, BusStopType, HyperlapseType, StatusType, TimecodeType, VolumeMapType } from "../types";
import type { Route } from "./+types/bus_.$bus";

export function meta({ loaderData }: Route.MetaArgs) {
    return [
        { title: [loaderData.pack?.operator, loaderData.category, `Bus Service ${loaderData.serviceNo} | One Stop Transport`].filter(Boolean).join(" ") },
        { name: "description", content: loaderData.description }
    ];
}

export async function loader({ params }: Route.LoaderArgs) {
    const serviceNo = params.bus;
    const [bus, hyperlapses, maps, timecodes] = await Promise.all([
        fetch(`${storageUrl}/bus/${serviceNo}.json`)
            .then(async (response): Promise<BusRouteType> => {
                if (response.status === 404) return { stops: [], services: [] };
                if (!response.ok) throw new Response("Failed to fetch bus service.", { status: 502 });
                return response.json();
            })
            .catch(error => {
                console.error(`Failed to fetch bus service for ${serviceNo}`, error);
                throw error;
            }),
        fetch(`${storageUrl}/hyperlapse/${serviceNo}.json`, { headers: { accept: "application/json" } })
            .then(response => response.ok ? response.json() : [])
            .catch(error => {
                console.error(`Failed to fetch hyperlapses for ${serviceNo}`, error);
                throw error;
            }) as Promise<HyperlapseType[]>,
        fetch(`${storageUrl}/map/${serviceNo}.geojson`)
            .then(response => response.ok ? response.json() : null)
            .catch(error => {
                console.error(`Failed to fetch bus map for ${serviceNo}`, error);
                throw error;
            }) as Promise<FeatureCollection<LineString>>,
        Promise.all([1, 2].map(direction =>
            fetch(`${storageUrl}/timecodes/${serviceNo}_${direction}.json`, { headers: { accept: "application/json" } })
                .then(response => response.ok ? response.json() : undefined)
                .catch(error => {
                    console.error(`Failed to fetch timecodes for ${serviceNo} direction ${direction}`, error);
                    throw error;
                }) as Promise<TimecodeType[] | undefined>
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

    return {
        serviceNo,
        pack, category, description,
        routes, services, hyperlapses, maps, timecodes
    };
}

function BusInfo({ service }: { service: BusServiceType }) {
    return (
        <Table>
            <TableHead>
                <TableRow>
                    <TableCell align="center">
                        <Typography>
                            {service.LoopDesc
                                ? `${service.OriginName} ↺ ${service.LoopDesc}`
                                : `${service.OriginName} → ${service.DestinationName}`}
                        </Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>AM Peak</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>AM Off Peak</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>PM Peak</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>PM Off Peak</Typography>
                    </TableCell>
                </TableRow>
            </TableHead>
            <TableBody>
                <TableRow>
                    <TableCell align="center">
                        <Typography>Frequency (minutes)</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.AM_Peak_Freq}</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.AM_Offpeak_Freq}</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.PM_Peak_Freq}</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.PM_Offpeak_Freq}</Typography>
                    </TableCell>
                </TableRow>
            </TableBody>
        </Table>
    );
}

maplibre.setWorkerUrl(workerUrl);

function BusMap({ map: collection, route, service, timecodes, handlePlay, statuses }: {
    map: FeatureCollection<LineString>,
    route: BusStopType[],
    service: BusServiceType,
    timecodes: Partial<Record<number, TimecodeType[]>>,
    handlePlay: (direction: number, start: number) => void,
    statuses: StatusType[]
}) {
    const container = useRef<HTMLDivElement>(null);
    const mapRef = useRef<maplibre.Map | null>(null);
    const [map, setMap] = useState<maplibre.Map | null>(null);
    const { palette } = useTheme();
    const { mode, systemMode } = useColorScheme();
    const colorMode = mode === "system" ? systemMode : mode;
    const highlight = useEffectEvent((map: maplibre.Map) => {
        if (!map.getLayer("next-stop")) return;
        map.setFilter("next-stop", ["in", ["id"], ["literal", [statuses.indexOf("current"), statuses.indexOf("next")]]]);
        map.setPaintProperty("next-stop", "circle-color", ["case", ["==", ["id"], statuses.indexOf("current")], palette.secondary.main, palette.primary.main]);
        const index = statuses.indexOf("next") >= 0 ? statuses.indexOf("next") : statuses.indexOf("current");
        if (route[index]) {
            const bounds = new maplibre.LngLatBounds([route[index].Longitude, route[index].Latitude], [route[index].Longitude, route[index].Latitude]);
            if (route[index - 1]) bounds.extend([route[index - 1].Longitude, route[index - 1].Latitude]);
            map.fitBounds(bounds, { padding: 20, maxZoom: 15, duration: 1000 });
        }
    });


    useEffect(() => {
        if (!colorMode) return;
        const bounds = new maplibre.LngLatBounds();
        route.forEach(stop => bounds.extend([stop.Longitude, stop.Latitude]));
        collection.features.forEach(f => f.geometry.coordinates.forEach(c => bounds.extend(c as [number, number])));
        const instance = new maplibre.Map({
            container: container.current!,
            style: `https://tiles.openfreemap.org/styles/${colorMode === "dark" ? "dark" : "positron"}`,
            bounds,
            fitBoundsOptions: { padding: 50 },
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
    }, [collection, route, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map || !colorMode) return;
        const routeColor = operatorMap[service.Operator]?.[colorMode] ?? palette.primary.main;
        map.addSource("route", { type: "geojson", data: collection });
        map.addLayer({ id: "route", type: "line", source: "route", paint: { "line-color": routeColor, "line-width": 4 } });
        const features = route.map((stop, index) => ({
            type: "Feature" as const,
            id: index,
            properties: {
                start: timecodes[stop.Direction]?.find(s => s.code === stop.BusStopCode)?.time?.[route.slice(0, index + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1] ?? 0,
                code: stop.BusStopCode,
                name: stop.BusStopName
            },
            geometry: { type: "Point" as const, coordinates: [stop.Longitude, stop.Latitude] }
        }));
        map.addSource("stops", { type: "geojson", data: { type: "FeatureCollection", features } });
        map.addLayer({
            id: "next-stop", type: "circle", source: "stops", filter: ["==", ["id"], -1],
            paint: { "circle-color": palette.primary.light, "circle-radius": ["interpolate", ["linear"], ["zoom"], 10, 7, 16, 12] }
        });
        map.addLayer({
            id: "stops", type: "circle", source: "stops",
            paint: {
                "circle-color": ["case", ["boolean", ["feature-state", "hover"], false], palette.common[colorMode === "dark" ? "white" : "black"], routeColor],
                "circle-radius": ["interpolate", ["linear"], ["zoom"],
                    10, ["case", ["boolean", ["feature-state", "hover"], false], 7, 5],
                    16, ["case", ["boolean", ["feature-state", "hover"], false], 12, 8]
                ]
            }
        });
        map.addSource("buses", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
        const context = new OffscreenCanvas(32, 32).getContext("2d")!;
        for (const color of [palette.success.main, palette.warning.main, palette.error.main, palette.text.disabled]) {
            if (map.hasImage(`bus-${color}`)) continue;
            context.clearRect(0, 0, 32, 32);
            context.beginPath();
            context.arc(16, 16, 15, 0, 2 * Math.PI);
            context.fillStyle = color;
            context.fill();
            context.strokeStyle = "#FFF";
            context.lineWidth = 2;
            context.stroke();
            map.addImage(`bus-${color}`, context.getImageData(0, 0, 32, 32), { pixelRatio: 2 });
        }
        map.addLayer({
            id: "buses", type: "symbol", source: "buses",
            layout: {
                "icon-allow-overlap": true, "icon-ignore-placement": true,
                "text-allow-overlap": true, "text-ignore-placement": true,
                "icon-image": "bus-{color}", "text-field": ["get", "type"], "text-size": 7
            },
            paint: { "text-color": ["match", ["get", "color"], palette.success.main, "#FFFFFF", palette.error.main, "#FFFFFF", "#000000"] }
        });
        highlight(map);
        return () => {
            if (mapRef.current !== map) return;
            ["buses", "stops", "next-stop", "route"].forEach(id => map.removeLayer(id));
            ["buses", "stops", "route"].forEach(id => map.removeSource(id));
        };
    }, [map, collection, route, service.Operator, timecodes, palette, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map) return;
        const popup = new maplibre.Popup({ closeButton: false, closeOnClick: false, offset: 8 });
        let hoveredStop: string | number | undefined;
        const click = (event: maplibre.MapLayerMouseEvent) => {
            const start = event.features?.[0]?.properties?.start;
            if (typeof start === "number") handlePlay(service.Direction, start);
        };
        const mousemove = (event: maplibre.MapLayerMouseEvent) => {
            const stop = event.features?.[0];
            if (!stop?.properties || stop.id === undefined || hoveredStop === stop.id) return;
            if (hoveredStop !== undefined) map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: false });
            hoveredStop = stop.id;
            map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: true });
            const content = document.createElement("div");
            content.style.cssText = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line";
            const stopCode = document.createElement("strong");
            stopCode.style.cssText = `font-family:Inter,sans-serif;font-weight:700;display:inline-block;width:4em;text-align:center;border-radius:4px;line-height:1.5;margin-right:4px;background:#A1D242;color:#222`;
            stopCode.textContent = stop.properties.code;
            content.replaceChildren(stopCode, stop.properties.name);
            popup.setLngLat(event.lngLat).setDOMContent(content).addTo(map);
            map.getCanvas().style.cursor = "pointer";
        };
        const mouseleave = () => {
            if (hoveredStop !== undefined) map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: false });
            hoveredStop = undefined;
            popup.remove();
            map.getCanvas().style.cursor = "";
        };
        map.on("click", "stops", click);
        map.on("mousemove", "stops", mousemove);
        map.on("mouseleave", "stops", mouseleave);
        return () => {
            popup.remove();
            if (mapRef.current !== map) return;
            map.off("click", "stops", click);
            map.off("mousemove", "stops", mousemove);
            map.off("mouseleave", "stops", mouseleave);
            if (hoveredStop !== undefined && map.getSource("stops")) map.setFeatureState({ source: "stops", id: hoveredStop }, { hover: false });
            map.getCanvas().style.cursor = "";
        };
    }, [map, collection, route, timecodes, service, handlePlay, palette, colorMode]);

    useEffect(() => {
        if (!map || mapRef.current !== map || !route.length) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        const controller = new AbortController();
        async function refresh() {
            try {
                const time = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Singapore", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date());
                const frequency = "06:30" <= time && time <= "08:30" ? "AM_Peak_Freq" : time <= "17:00" ? "AM_Offpeak_Freq" : time <= "19:00" ? "PM_Peak_Freq" : "PM_Offpeak_Freq";
                const spacing = 0.75 * Math.min((service[frequency].match(/\d+/g)?.map(Number).reduce((sum, value, _, values) => sum + value / values.length, 0)) ?? 14, 14);
                const dist = route.at(-1)!.Distance;
                const stops = route.slice();
                if (["02099", "03239", "11009", "11379", "22609", "44989", "84299"].includes(stops.at(-1)?.BusStopCode ?? "")) stops.pop();
                const sampled = stops.filter((stop, i) =>
                    i === stops.length - 2 || Math.floor((dist - stop.Distance) / spacing) != Math.floor((dist - stops.at(i - 1)!.Distance) / spacing)
                );

                const arrivals = await Promise.allSettled(sampled.map(stop =>
                    fetch(`/api/bus-arrival?BusStopCode=${stop.BusStopCode}&ServiceNo=${stop.ServiceNo}${stop.ServiceSuffix}`, { signal: controller.signal })
                        .then(response => {
                            if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                            return response.json() as Promise<BusArrivalType>;
                        })
                        .catch(error => {
                            if (!controller.signal.aborted) console.error(`Failed to fetch bus arrivals for ${stop.BusStopCode}`, error);
                            throw error;
                        })
                ));

                if (!active || !map || mapRef.current !== map) return;
                const unique: { coordinates: [number, number], color: string, type: string, sources: Set<number> }[] = [];
                arrivals.forEach((arrival, source) => {
                    const svc = arrival.status === "fulfilled" ? arrival.value?.Services?.[0] : undefined;
                    [svc?.NextBus, svc?.NextBus2, svc?.NextBus3].forEach(bus => {
                        if (!bus) return;
                        const [lng, lat] = [parseFloat(bus.Longitude), parseFloat(bus.Latitude)];
                        const color = bus.Load === "SEA" ? palette.success.main
                            : bus.Load === "SDA" ? palette.warning.main
                                : bus.Load === "LSD" ? palette.error.main
                                    : palette.text.disabled;
                        if (!lng || !lat) return;
                        const match = unique.find(u => !u.sources.has(source) && Math.hypot(u.coordinates[0] - lng, u.coordinates[1] - lat) < 0.001);
                        if (match) match.sources.add(source);
                        else unique.push({ coordinates: [lng, lat], color, type: bus.Type, sources: new Set([source]) });
                    });
                });

                (map.getSource("buses") as maplibre.GeoJSONSource).setData({
                    type: "FeatureCollection",
                    features: unique.map(({ coordinates, color, type }) => ({
                        type: "Feature" as const,
                        properties: { color, type },
                        geometry: { type: "Point" as const, coordinates }
                    }))
                });
            } catch (error) {
                if (active) console.error("Failed to update bus positions", error);
            } finally {
                if (active) timer = setTimeout(refresh, 20_000);
            }
        }
        void refresh();
        return () => {
            active = false;
            controller.abort();
            clearTimeout(timer);
        };
    }, [map, collection, route, service, palette, colorMode]);

    useEffect(() => {
        if (map && mapRef.current === map) highlight(map);
    }, [map, statuses]);

    return (
        <Paper ref={container} role="region" aria-label="Map" sx={{ flex: { md: 1 }, minWidth: 0, width: "100%", aspectRatio: { xs: "16 / 9", md: "auto" }, "& .maplibregl-popup-content": { padding: "5px" } }} />
    );
}

function BusHyperlapses({ hyperlapse, iframe }: { hyperlapse: HyperlapseType, iframe: React.RefObject<HTMLIFrameElement | null> }) {
    const params = new URLSearchParams({
        rel: "0",
        playsinline: "1",
        enablejsapi: "1",
        mute: "1",
        cc_load_policy: "0"
    });
    return (
        <Card sx={{ flex: { md: 1 }, minWidth: 0, width: "100%" }}>
            <CardMedia
                component="iframe"
                ref={iframe}
                src={`https://www.youtube.com/embed/${encodeURIComponent(hyperlapse.videoId)}?${params}`}
                allow="autoplay; encrypted-media"
                sx={{ aspectRatio: "16 / 9", border: 0 }}
            />
            <Box sx={{ bgcolor: "action.selected", color: "text.secondary", textAlign: "center", p: 0.5 }}>
                Updated {new Date(hyperlapse.publishedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
            </Box>
        </Card>
    );
}

function BusJourney({ route, timecodes, handlePlay, statuses }: {
    route: BusStopType[],
    service: BusServiceType,
    timecodes: Partial<Record<number, TimecodeType[]>>,
    handlePlay: (direction: number, start: number) => void,
    statuses: StatusType[]
}) {
    const container = useRef<HTMLDivElement>(null);
    const activeStop = useRef<HTMLTableRowElement>(null);
    const activeIndex = statuses.findIndex(status => status === "current" || status === "next");

    useEffect(() => {
        if (!container.current) return;
        if (!activeStop.current) {
            container.current.scrollTop = 0;
        } else {
            container.current.scrollTop += activeStop.current.getBoundingClientRect().top - container.current.getBoundingClientRect().top;
        }
    }, [activeIndex, route]);

    return (
        <TableContainer component={Paper} ref={container} tabIndex={0} role="region" sx={{ maxHeight: "80vh", scrollBehavior: "smooth", bgcolor: "action.hover" }}>
            <Table>
                <TableHead>
                    <TableRow>
                        <TableCell></TableCell>
                        <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>#</TableCell>
                        <TableCell align="center">km</TableCell>
                        <TableCell align="center">Code</TableCell>
                        <TableCell align="left" colSpan={2}>Name</TableCell>
                        <TableCell align="left">Station</TableCell>
                        <TableCell></TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {route.map((stop, index) => (
                        <BusSequence
                            key={`${stop.ServiceNo}${stop.ServiceSuffix}-${stop.Direction}-${stop.StopSequence}`}
                            currentStop={stop}
                            previousStop={route[index - 1]}
                            status={statuses[index] ?? "later"}
                            activeRef={index === activeIndex ? activeStop : undefined}
                            play={() => handlePlay(stop.Direction,
                                timecodes[stop.Direction]?.find(s => s.code === stop.BusStopCode)?.time?.[
                                route.slice(0, index + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1
                                ] ?? 0)}
                        />
                    ))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80vh" }} />
        </TableContainer>
    );
}

function BusSequence({ currentStop, previousStop, status, activeRef, play }: { currentStop: BusStopType, previousStop: BusStopType, status: StatusType, activeRef?: React.Ref<HTMLTableRowElement>, play: () => void }) {
    const [loading, setLoading] = useState(false);
    const [open, setOpen] = useState(false);
    const [arrival, setArrival] = useState<BusArrivalType | null>(null);
    const arrivalRef = useRef<HTMLDivElement>(null);
    const { palette } = useTheme();

    useEffect(() => {
        if (!open) return;
        let active = true;
        let timer: ReturnType<typeof setTimeout>;
        function fetchStopData() {
            const arrivalParams = new URLSearchParams({
                BusStopCode: currentStop.BusStopCode,
                ServiceNo: `${currentStop.ServiceNo}${currentStop.ServiceSuffix}`
            });
            fetch(`/api/bus-arrival?${arrivalParams}`)
                .then(response => {
                    if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
                    return response.json() as Promise<BusArrivalType>;
                })
                .then(arrival => {
                    if (!active) return;
                    setArrival(arrival);
                    if (arrivalRef.current && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
                        arrivalRef.current.animate(
                            [{ color: palette.secondary.light }, { color: getComputedStyle(arrivalRef.current).color }],
                            { duration: 1000 }
                        );
                    }
                })
                .catch(error => { if (active) console.error("Failed to fetch bus arrivals", error); })
                .finally(() => {
                    if (!active) return;
                    setLoading(false);
                    timer = setTimeout(fetchStopData, 20_000);
                });
        }
        fetchStopData();
        return () => {
            active = false;
            clearTimeout(timer);
        };
    }, [open, currentStop, palette]);

    function handleDropdown() {
        if (!open) setLoading(true);
        setOpen(prev => !prev);
    }

    return (<>
        {(!previousStop || previousStop.RoadName !== currentStop.RoadName) &&
            <TableRow>
                <TableCell align="center" colSpan={8}>
                    <Typography>{currentStop.RoadName}</Typography>
                </TableCell>
            </TableRow>}
        <TableRow ref={activeRef} sx={theme => ({
            backgroundColor: { current: "secondary.light", next: "primary.light", previous: undefined, later: undefined }[status],
            ...theme.applyStyles("dark", {
                backgroundColor: { current: "secondary.dark", next: "primary.dark", previous: undefined, later: undefined }[status]
            })
        })}>
            <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                <IconButton aria-label="Play video" size="small" onClick={play}>
                    <PlayCircleIcon />
                </IconButton>
            </TableCell>
            <TableCell align="center" sx={{ display: { xs: "none", sm: "table-cell" } }}>{currentStop.StopSequence}</TableCell>
            <TableCell align="center">{currentStop.Distance.toFixed(1)}</TableCell>
            <TableCell align="center">
                <Link component={RouterLink} to={`/stop/${encodeURIComponent(currentStop.BusStopCode)}`} underline="hover">
                    <Chip component="span" size="small" label={currentStop.BusStopCode} sx={{
                        width: "4em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                        fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                        position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                        bgcolor: "#A1D242", color: "#222"
                    }} />
                </Link>
            </TableCell>
            <TableCell align="left" colSpan={2}>{currentStop.BusStopName}</TableCell>
            <TableCell align="left">
                {currentStop.StnCode?.map((codes, i, a) => (
                    <Box key={i}>
                        <Link component={RouterLink} to={`/station/${currentStop.StnName[i].toLowerCase().replaceAll(" ", "-")}`} variant="body2" underline="hover">
                            {codes.split(/\s+/).map((text, index) => (
                                <Chip key={index} component="span" size="small" label={text} sx={{
                                    mr: 0.5, width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                    fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                    position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                    bgcolor: lineMap[text.slice(0, 2)]?.light,
                                    color: ["CC", "CR", "CP"].includes(text.slice(0, 2)) ? "#222" : "#FFF"
                                }} />
                            ))}
                        </Link>
                        {i < a.length - 1 && "\n"}
                    </Box>
                ))}
            </TableCell>
            <TableCell align="right" sx={{ whiteSpace: "nowrap" }}>
                <IconButton aria-label="Expand Dropdown" aria-expanded={open} size="small" onClick={handleDropdown}>
                    {loading ? <SyncIcon /> : open ? <KeyboardArrowUpIcon /> : <KeyboardArrowDownIcon />}
                </IconButton>
            </TableCell>
        </TableRow >
        <TableRow>
            <TableCell colSpan={8} sx={{ p: 0, borderBottom: 0 }}>
                <Collapse in={open && !loading}>
                    <Container maxWidth={false} sx={{ border: 1, borderColor: "primary.main", p: 0, textAlign: "center" }}>
                        <Grid container>
                            <Grid ref={arrivalRef} size={{ xs: 6, md: 3 }}>
                                <BusArrival stop={currentStop} arrival={arrival} open={open} />
                            </Grid>
                            <Grid size={{ xs: 6, md: 3 }}>
                                <BusFirstLast stop={currentStop} />
                            </Grid>
                            <Grid size={{ xs: 12, md: 6 }}>
                                <BusAltRoutes stop={currentStop} />
                            </Grid>
                        </Grid>
                    </Container>
                </Collapse>
            </TableCell>
        </TableRow>
    </>);
}

function BusAltRoutes({ stop }: { stop: BusStopType }) {
    const services = [...new Set(stop.AltSvcNo.map((number, i) => `${number}${stop.AltSvcSuffix[i]}`))];
    return (
        <Stack direction="row">
            {services.length > 0 && <Box sx={{ flex: 1, minWidth: 0, p: 1, textAlign: "center" }}>
                <Typography sx={{ mb: 1 }}>Other Services</Typography>
                {services.map(code => (
                    <Link key={code} component={RouterLink} to={`/bus/${code}`} underline="hover" sx={{ display: "inline-block", mr: 1 }}>{code}</Link>
                ))}
            </Box>}
            {stop.StnCode.length > 0 && <Box sx={{ flex: 1, minWidth: 0, p: 1, textAlign: "center" }}>
                <Typography sx={{ mb: 1 }}>Nearby Stations</Typography>
                {stop.StnCode.map((codes, i, a) => (
                    <Box key={i}>
                        <Link component={RouterLink} to={`/station/${stop.StnName[i].toLowerCase().replaceAll(" ", "-")}`} variant="body2" underline="hover">
                            {codes.split(/\s+/).map((text, index) => (
                                <Chip key={index} component="span" size="small" label={text} sx={{
                                    mr: 0.5, width: "3.5em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                    fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                    position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                    bgcolor: lineMap[text.slice(0, 2)]?.light,
                                    color: ["CC", "CR", "CP"].includes(text.slice(0, 2)) ? "#222" : "#FFF"
                                }} />
                            ))}{" "}
                            {`${stop.StnName[i]} Exit ${stop.StnExit[i]}`}
                        </Link>
                        {i < a.length - 1 && "\n"}
                    </Box>
                ))}
            </Box>}
        </Stack>
    );
}

function BusFirstLast({ stop }: { stop: BusStopType }) {
    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            <Typography>First / Last Bus</Typography>
            <Table size="small" aria-label="First and last bus timings">
                <TableHead>
                    <TableRow>
                        <TableCell>Day</TableCell>
                        <TableCell align="center" scope="col">Mon–Fri</TableCell>
                        <TableCell align="center" scope="col">Sat</TableCell>
                        <TableCell align="center" scope="col">Sun / PH</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {[
                        ["First", stop.WD_FirstBus, stop.SAT_FirstBus, stop.SUN_FirstBus],
                        ["Last", stop.WD_LastBus, stop.SAT_LastBus, stop.SUN_LastBus]
                    ].map(([label, weekday, saturday, sunday]) => (
                        <TableRow key={label}>
                            <TableCell component="th" scope="row">{label}</TableCell>
                            <TableCell align="center">{weekday}</TableCell>
                            <TableCell align="center">{saturday}</TableCell>
                            <TableCell align="center">{sunday}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Box>
    );
}

function BusArrival({ stop, arrival, open }: { stop: BusStopType, arrival: BusArrivalType | null, open: boolean }) {
    const [, setTick] = useState(0);
    useEffect(() => {
        if (!open) return;
        const timer = setInterval(() => setTick(tick => tick + 1), 1000);
        return () => clearInterval(timer);
    }, [open]);
    const service = arrival?.Services[0];
    const now = new Date().getTime();

    return (
        <Box sx={{ flex: 1, minWidth: 0, p: 1 }}>
            {service ? <>
                <Typography sx={{ mb: 1 }}>Next Bus</Typography>
                <Stack direction="row" sx={{ justifyContent: "space-evenly", gap: 1 }}>
                    {[service.NextBus, service.NextBus2, service.NextBus3].filter(timing => Number.isFinite(Date.parse(timing?.EstimatedArrival))).map((timing, i, buses) => {
                        const estimated = Date.parse(timing.EstimatedArrival);
                        const seconds = Math.ceil((estimated - now) / 1000);
                        let timer = seconds <= 0 ? " Now " : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`.padStart(5, "0");
                        if (((seconds - 1) % 4 + 4) % 4 >= 2 && (i === 0 || i === buses.length - 1)) {
                            const day = new Date(estimated + (8 - 3) * 3_600_000);
                            const prefix = !day.getUTCDay() || holidays.includes(day.toISOString().slice(0, 10)) ? "SUN" : day.getUTCDay() === 6 ? "SAT" : "WD";
                            for (const label of ["First", "Last"] as const) {
                                if (i !== (label === "First" ? 0 : buses.length - 1)) continue;
                                const hhmm = stop[`${prefix}_${label}Bus`]?.replace(":", "");
                                if (!hhmm || !/^([01]\d|2[0-3])[0-5]\d$/.test(hhmm)) continue;
                                const scheduled = ((+hhmm.slice(0, 2) + 24 - 3) % 24 * 60 + +hhmm.slice(2)) * 60_000;
                                const delay = day.getTime() % 86_400_000 - scheduled;
                                if (label === "First" ? delay <= 300_000 : delay >= -300_000) {
                                    timer = label;
                                    break;
                                }
                            }
                        }
                        const load = occupancyMap[timing.Load];
                        const description = `${typeMap[timing.Type] ?? "Bus"} · ${load ? load + " occupancy" : "Occupancy unavailable"}`;
                        return (
                            <Stack key={i} sx={{ flex: 1, alignItems: "center", gap: 0.5 }}>
                                <Typography sx={{ fontFamily: "monospace", whiteSpace: "pre", minWidth: "3.5rem", textAlign: "center" }}>{timer}</Typography>
                                {(timing.Type || load) && (
                                    <Chip label={typeMap[timing.Type] ?? (timing.Type || "Bus")} sx={{ width: "4rem", flexShrink: 0 }} size="small" title={description} aria-label={description}
                                        color={timing.Load === "SEA" ? "success" : timing.Load === "SDA" ? "warning"
                                            : timing.Load === "LSD" ? "error" : "default"} />
                                )}
                            </Stack>
                        );
                    })}
                </Stack>
            </> : <Typography>Arrivals Unavailable</Typography>}
        </Box>
    );
}

function BusVolume({ route }: { route: BusStopType[] }) {
    const [period, setPeriod] = useState("202609");
    const [day, setDay] = useState(false);
    const [hour, setHour] = useState(new Date().getHours());
    const [weekday, setWeekday] = useState([0, 6].includes(new Date().getDay()) ? false : true);
    const [loading, setLoading] = useState(false);
    const [volume, setVolume] = useState<Record<string, VolumeMapType> | null>(null);

    useEffect(() => {
        if (loading) return;
        if (volume?.[period]) return;

        async function fetchVolume() {
            setLoading(true);
            const volumeParams = new URLSearchParams({ Period: period });
            route.forEach(origin => volumeParams.append("Origin", origin.BusStopCode));
            route.forEach(destination => volumeParams.append("Destination", destination.BusStopCode));
            const volumeResponse = await fetch(`/api/od-volume?${volumeParams}`);
            const volumeData = await volumeResponse.json();
            setVolume(prev => ({ ...(prev ?? {}), [period]: volumeData }));
            setLoading(false);
        }

        fetchVolume();
    }, [period, route, volume, loading]);

    return (
        <Container sx={{ maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {loading ? "Loading" : (
                <>
                    <Stack direction="row" spacing={2} sx={{ justifyContent: "center", flexShrink: 0 }}>
                        <FormControl size="small">
                            <InputLabel>Period</InputLabel>
                            <Select value={period} label="Period" onChange={e => setPeriod(e.target.value)}>
                                <MenuItem value="202603">Mar 2026</MenuItem>
                                <MenuItem value="202606">Jun 2026</MenuItem>
                                <MenuItem value="202609">Sep 2026</MenuItem>
                            </Select>
                        </FormControl>
                        <FormControlLabel
                            control={<Switch checked={weekday} onChange={e => setWeekday(e.target.checked)} />}
                            label={weekday ? "Weekday" : "Weekend"}
                        />
                        <FormControlLabel
                            control={<Switch checked={day} onChange={e => setDay(e.target.checked)} />}
                            label={day ? "By Day" : "By Hour"}
                        />
                    </Stack>
                    {!day && (
                        <Stack direction="row" spacing={2} sx={{ p: 2, flexShrink: 0 }}>
                            <Typography id="hour-slider" sx={{ whiteSpace: "nowrap" }}>
                                {`${hour.toString().padStart(2, "0")}:00 – ${hour.toString().padStart(2, "0")}:59`}
                            </Typography>
                            <Slider aria-labelledby="hour-slider" value={hour} max={23}
                                marks valueLabelDisplay="auto" onChange={(_, value) => setHour(value as number)}
                            />
                        </Stack>
                    )}
                    <TableContainer component={Paper} tabIndex={0} role="region" aria-label="Origin-Destination Volumes" sx={{ flex: 1, minHeight: 0, overflow: "auto" }}>
                        <Table>
                            <TableBody>
                                <TableRow>
                                    <TableCell align="center" sx={{ backgroundColor: "background.paper", left: 0, position: "sticky", top: 0, zIndex: 4 }}>↱</TableCell>
                                    {route.map(destination => (
                                        <TableCell align="center" key={destination.StopSequence} sx={{ backgroundColor: "background.paper", position: "sticky", top: 0, verticalAlign: "bottom", zIndex: 2 }}>
                                            <Chip component="span" size="small" label={destination.BusStopCode} sx={{
                                                width: "4em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                                bgcolor: "#A1D242", color: "#222"
                                            }} />
                                        </TableCell>
                                    ))}
                                </TableRow>
                                {volume?.[period] && route.map((origin, i) => (
                                    <TableRow key={origin.StopSequence}>
                                        <TableCell align="right" sx={{ backgroundColor: "background.paper", position: "sticky", whiteSpace: "nowrap", left: 0, zIndex: 1 }}>
                                            <Typography variant="caption">
                                                {origin.BusStopName}<Chip component="span" size="small" label={origin.BusStopCode} sx={{
                                                    ml: "0.5em", width: "4em", height: "1.5em", flexShrink: 0, borderRadius: 1,
                                                    fontSize: "0.9em", fontWeight: 700, verticalAlign: "middle",
                                                    position: "relative", top: "-0.1em", "& > .MuiChip-label": { px: "0.25em" },
                                                    bgcolor: "#A1D242", color: "#222"
                                                }} />
                                            </Typography>
                                        </TableCell>
                                        {route.map((destination, j) => {
                                            const trip = volume?.[period]?.[origin.BusStopCode]?.[destination.BusStopCode];
                                            const commuters = i < j
                                                ? trip
                                                    ? day
                                                        ? (trip[weekday ? "wd" : "we"] ?? []).reduce((acc, val) => acc + val, 0)
                                                        : (trip[weekday ? "wd" : "we"] ?? [])[hour] ?? 0
                                                    : 0
                                                : null;
                                            return (
                                                <TableCell align="right" key={destination.StopSequence}>
                                                    <Typography variant="body2" sx={{
                                                        color: (commuters === null || commuters === 0)
                                                            ? "text.disabled"
                                                            : commuters <= 100
                                                                ? "info.main"
                                                                : commuters <= 400
                                                                    ? "success.main"
                                                                    : commuters <= 1600
                                                                        ? "warning.main"
                                                                        : "error.main"
                                                    }}>
                                                        {commuters === null ? "-" : commuters}
                                                    </Typography>
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </>
            )}
        </Container>
    )
}

export default function Bus({
    loaderData: { serviceNo, pack, category, description, routes, services, hyperlapses, maps, timecodes }
}: Route.ComponentProps) {
    const typeName = busType.find(type => type.services.flat().includes(serviceNo))?.name;
    const { palette } = useTheme();
    const [direction, setDirection] = useState(1);
    const [journey, setJourney] = useState(false);
    const [volume, setVolume] = useState<string | null>(null);
    const route = useMemo(() => routes.filter(stop => stop.Direction === direction), [routes, direction]);
    const service = services.filter(s => s.Direction === direction).at(0)!;
    const hyperlapse = hyperlapses.filter(h => h.Direction === direction).at(0);
    const map = useMemo(() => ({ ...maps, features: maps.features.filter(f => String(f.properties?.direction) === String(direction)) }), [maps, direction]);
    const iframe = useRef<HTMLIFrameElement>(null);
    const [stopStatuses, setStopStatuses] = useState<{ videoId: string, direction: number, statuses: StatusType[] } | null>(null);
    const statuses = stopStatuses?.videoId === hyperlapse?.videoId && stopStatuses?.direction === direction ? stopStatuses.statuses : [];

    useEffect(() => {
        if (!hyperlapse) return;
        const listen = window.setInterval(() => iframe.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening" }), "https://www.youtube.com"), 1000);
        const onMessage = (event: MessageEvent) => {
            if (event.origin !== "https://www.youtube.com" || event.source !== iframe.current?.contentWindow || typeof event.data !== "string" || !event.data.trimStart().startsWith("{")) return;
            const { event: type, info }: { event?: string, info?: { currentTime?: unknown } } = JSON.parse(event.data);
            const time = info?.currentTime;
            if (type !== "infoDelivery" || typeof time !== "number" || !Number.isFinite(time)) return;
            let nextTime = Infinity, nextIndex: number | null = null;
            const statuses: StatusType[] = [];
            route.forEach((stop, index) => {
                const stopTime = timecodes[direction]?.find(s => s.code === stop.BusStopCode)?.time?.[
                    route.slice(0, index + 1).filter(s => s.BusStopCode === stop.BusStopCode).length - 1
                ];
                statuses.push(stopTime !== undefined && stopTime + 3 <= time ? "previous" : "later");
                if (stopTime !== undefined && stopTime + 3 > time && stopTime < nextTime) {
                    [nextTime, nextIndex] = [stopTime, index];
                }
            });
            if (nextIndex !== null) statuses[nextIndex] = time >= nextTime ? "current" : "next";
            setStopStatuses(previous => previous?.videoId === hyperlapse.videoId && previous.direction === direction &&
                previous.statuses.length === statuses.length && previous.statuses.every((status, index) => status === statuses[index])
                ? previous : { videoId: hyperlapse.videoId, direction, statuses });
        };
        window.addEventListener("message", onMessage);
        return () => {
            window.clearInterval(listen);
            window.removeEventListener("message", onMessage);
        };
    }, [direction, hyperlapse, route, timecodes]);

    const handlePlay = useCallback((_direction: number, start: number) => {
        const target = iframe.current?.contentWindow;
        if (!target) return;
        const send = (func: string, args: unknown[] = []) =>
            target.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube.com");
        send("seekTo", [start, true]);
    }, []);

    return (
        <Container sx={{ pb: 2, textAlign: { xs: "center", md: "left" } }}>
            <Breadcrumbs aria-label="Breadcrumb" maxItems={3}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/bus" underline="hover">Bus</Link>
                <Typography color="text.primary" aria-current="page">{serviceNo}</Typography>
            </Breadcrumbs>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", columnGap: 1 }}>
                <Typography component="h1" variant="h3" sx={{ textAlign: { xs: "center", md: "left" } }}>
                    Bus Service {serviceNo}
                </Typography>
                <Stack direction="row" sx={{ width: "100%", order: { md: 1 }, flexWrap: "wrap", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    {[
                        { label: category, to: `/bus?view=type#${encodeURIComponent(`type-${typeName}`)}` },
                        { label: pack?.name, to: `/bus?view=package#${encodeURIComponent(`package-${pack?.name}`)}` },
                        { label: pack?.operator, to: `/bus?${new URLSearchParams({ view: "package", operator: pack?.operator ?? "" })}` }
                    ].filter(({ label }) => Boolean(label)).map(({ label, to }) => (
                        <Chip key={label} label={label} component={RouterLink} to={to} clickable sx={{ borderRadius: 1, fontSize: "1rem" }} />
                    ))}
                </Stack>
                {
                    services.some(s => s.Direction === 2) &&
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: { xs: 1, md: 0 } }}>
                        <Typography>Direction</Typography>
                        <ToggleButtonGroup aria-label="Direction" sx={{ border: 1, borderColor: "divider", borderRadius: 6, p: 0.5 }} value={direction} size="small" exclusive onChange={(_, value) => {
                            if (value) {
                                setDirection(value);
                                setJourney(false);
                            }
                        }}>
                            {services.map(s => (
                                <ToggleButton key={s.Direction} value={s.Direction} aria-label={`Direction ${s.Direction} to ${s.DestinationName}`} style={{
                                    border: 0, borderRadius: 20, width: 30, height: 30, padding: 0,
                                    backgroundColor: s.Direction === direction ? palette.primary.main : undefined
                                }}>{s.Direction}</ToggleButton>
                            ))}
                        </ToggleButtonGroup>
                    </Stack>
                }
            </Stack>
            <Typography component="p" sx={{ mt: 1, color: "text.secondary", textAlign: { xs: "center", md: "left" } }}>
                {description}
            </Typography>
            <Box sx={{ mt: 1 }}>
                <BusInfo service={service} />
            </Box>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                <BusMap map={map} route={route} service={service} timecodes={timecodes} handlePlay={handlePlay} statuses={statuses} />
                {hyperlapse && <BusHyperlapses hyperlapse={hyperlapse} iframe={iframe} />}
            </Stack>
            <Stack direction={{ xs: "column", md: "row" }} sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mt: 1 }}>
                <Typography component="h2" variant="h4" sx={{ display: { xs: "none", md: "block" } }}>{journey ? "Origin-Destination Volumes" : "Route Information"}</Typography>
                <ToggleButtonGroup aria-label="Route view" sx={{ border: 1, borderColor: "divider", borderRadius: 6, p: 0.5 }} value={journey} size="small" exclusive onChange={(_, value) => {
                    if (typeof value === "boolean") {
                        setJourney(value);
                        if (value) setVolume(`${serviceNo}-${direction}`);
                    }
                }}>
                    {[false, true].map(value => (
                        <ToggleButton key={String(value)} value={value} style={{
                            border: 0, borderRadius: 20,
                            backgroundColor: value === journey ? palette.primary.main : undefined
                        }}>{value ? "O-D Volumes" : "Route Info"}</ToggleButton>
                    ))}
                </ToggleButtonGroup>
            </Stack>
            <Box sx={{ mt: 1 }}>
                {!journey && <BusJourney route={route} service={service} timecodes={timecodes} handlePlay={handlePlay} statuses={statuses} />}
                <Box hidden={!journey}>
                    {volume === `${serviceNo}-${direction}` && <BusVolume key={volume} route={route} />}
                </Box>
            </Box>
        </Container>
    );
}
