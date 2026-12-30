import { slugifyStation } from "./format";
import { lightTrainLines, separateStations, trainLines, trainThemeMap } from "./train";

import type { Feature, LineString, Position } from "geojson";
import type * as maplibre from "maplibre-gl";
import type { TrainStationType } from "../types";

export const popupStyle = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";

export function createCaplet(key: "stop" | "station", codes: string) {
    const base = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;"
        + "width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;line-height:1.5";
    if (key === "stop") {
        const caplet = document.createElement("strong");
        caplet.style.cssText = `${base};border-radius:4px;margin-right:4px;background:#A1D242;color:#222`;
        caplet.textContent = codes;
        return [caplet];
    }
    const ids = codes.trim().split(/\s+/).filter(Boolean), joined = ids.length > 1 && !ids.every(id => separateStations.has(id));
    return ids.map((id, i) => {
        const caplet = document.createElement("strong"), prefix = id.slice(0, 2);
        caplet.textContent = id.replace(/^([A-Z]{2})(?=\d)/, "$1 ");
        const radius = !joined ? "0.375em / 50%"
            : i === 0 ? "0.375em 0 0 0.375em / 50% 0 0 50%"
                : i === ids.length - 1 ? "0 0.375em 0.375em 0 / 0 50% 50% 0" : "0";
        if (trainThemeMap[prefix]) caplet.style.cssText = [
            `${base};white-space:nowrap;border-radius:${radius};margin-right:${!joined || i === ids.length - 1 ? "4px" : "1px"}`,
            `background:${trainThemeMap[prefix].light};color:${lightTrainLines.has(prefix) ? "#222" : "#FFF"}`,
        ].join(";");
        return caplet;
    });
}

export function addCapletShape(map: maplibre.Map, features: Feature[], key: "stop" | "station", fallback: string) {
    const ctx = new OffscreenCanvas(150, 60).getContext("2d")!;
    ctx.font = "700 40px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const { properties } of features) {
        const code = properties?.[key];
        if (code == null || map.hasImage(`${key}-${code}`)) continue;
        const prefix = properties!.lineCode;
        ctx.clearRect(0, 0, 150, 60);
        ctx.beginPath();
        ctx.roundRect(0, 0, 150, 60, key === "stop" ? 16 : { x: 15, y: 30 });
        ctx.fillStyle = key === "stop" ? "#A1D242" : trainThemeMap[prefix]?.light ?? fallback;
        ctx.fill();
        ctx.fillStyle = key === "stop" || lightTrainLines.has(prefix) ? "#222" : "#FFF";
        ctx.fillText(String(code).replace(/^([A-Z]{2})(?=\d)/, "$1 "), 75, 30, 134);
        map.addImage(`${key}-${code}`, ctx.getImageData(0, 0, 150, 60), { pixelRatio: 4 });
    }
}

export function addBusShape(map: maplibre.Map, colors: string[], width = 48) {
    const ctx = new OffscreenCanvas(width, 32).getContext("2d")!;
    for (const color of colors) {
        if (map.hasImage(`bus-${color}`)) continue;
        ctx.clearRect(0, 0, width, 32);
        ctx.beginPath();
        ctx.roundRect(1, 1, width - 2, 30, 8);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = "#FFF";
        ctx.lineWidth = 2;
        ctx.stroke();
        map.addImage(`bus-${color}`, ctx.getImageData(0, 0, width, 32), { pixelRatio: 2 });
    }
}

export function addTrainShape(map: maplibre.Map, mode: "light" | "dark") {
    const ctx = new OffscreenCanvas(56, 56).getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 28, 28);
    ctx.strokeStyle = "#FFF";
    const half = 15 * Math.tan(20 * Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(half, 5);
    ctx.lineTo(-half, 5);
    ctx.closePath();
    for (const { prefixes: [code] } of Object.values(trainLines)) {
        if (map.hasImage(`train-${code}`)) continue;
        ctx.clearRect(-14, -14, 28, 28);
        ctx.fillStyle = trainThemeMap[code][mode];
        ctx.fill();
        ctx.stroke();
        map.addImage(`train-${code}`, ctx.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
    }
}

export function buildBusTracks(
    features: Feature<LineString>[], stops: { lng: number; lat: number; distance: number }[], origin?: Position
): Position[][] {
    const lines = features.map(feature => feature.geometry.coordinates).filter(list => list.length > 1);
    const poly: Position[] = [];
    for (const [i, raw] of lines.entries()) {
        const list = [...raw], prev = poly.at(-1) ?? origin ?? (stops[0] ? [stops[0].lng, stops[0].lat] : undefined);
        if (prev && Math.hypot(list.at(-1)![0] - prev[0], list.at(-1)![1] - prev[1]) < Math.hypot(list[0][0] - prev[0], list[0][1] - prev[1])) {
            list.reverse();
        }
        poly.push(...(i ? list.slice(1) : list));
    }
    if (!stops.length) return poly.length > 1 ? [poly] : [];
    if (poly.length < 2) return stops.slice(0, -1).map((stop, i) => [[stop.lng, stop.lat], [stops[i + 1].lng, stops[i + 1].lat]]);
    const cum = [0];
    for (let i = 1; i < poly.length; i++) cum.push(cum[i - 1] + Math.hypot(poly[i][0] - poly[i - 1][0], poly[i][1] - poly[i - 1][1]));
    const snaps: { index: number; dist: number; point: Position }[] = [], base = stops.length > 1 ? stops[0].distance : 0;
    let floor = 0;
    for (const stop of stops) {
        const target = (stop.distance - base) / 111.32;
        let best = Infinity, chosen = { index: floor, dist: cum[floor], point: [stop.lng, stop.lat] as Position };
        for (let i = Math.max(1, floor + 1); i < poly.length; i++) {
            const [x, y] = poly[i - 1], dx = poly[i][0] - x, dy = poly[i][1] - y, len = Math.hypot(dx, dy);
            if (!len) continue;
            const t = Math.max(0, Math.min(1, ((stop.lng - x) * dx + (stop.lat - y) * dy) / len ** 2));
            const px = x + t * dx, py = y + t * dy, dist = cum[i - 1] + t * len;
            const score = Math.hypot(px - stop.lng, py - stop.lat) + Math.abs(dist - target) * 0.01;
            if (score < best) { best = score; chosen = { index: i - 1, dist, point: [px, py] }; }
        }
        floor = chosen.index;
        snaps.push(chosen);
    }
    if (stops.length === 1) {
        const { index, point } = snaps[0];
        return [[...poly.slice(0, index + 1), point], [point, ...poly.slice(index + 1)]];
    }
    return stops.slice(0, -1).map((stop, i) => {
        const a = snaps[i], b = snaps[i + 1];
        if (!a || !b || b.dist < a.dist) return [[stop.lng, stop.lat], [stops[i + 1].lng, stops[i + 1].lat]];
        return [a.point, ...poly.slice(a.index + 1, b.index + 1), b.point];
    });
}

export function buildTrainTracks(
    maps: { features: Feature[]; stations: TrainStationType[]; tracks?: Record<string, Position[]>; directionalTracks?: boolean }[],
    trips?: { stops: readonly (readonly [string, ...unknown[]])[] }[]
): Record<string, Position[]> {
    const tracks: Record<string, Position[]> = {};
    for (const map of maps) {
        if (map.directionalTracks && map.tracks) { Object.assign(tracks, map.tracks); continue; }
        const codes = new Map<string, string>(), routes = new Map<number, Position[][]>();
        const names = new Map(map.stations.map(station => [slugifyStation(station.english), station.code]));
        for (const { geometry, properties } of map.features) {
            if (geometry.type === "Point") {
                const code = names.get(slugifyStation(properties?.["name:en"] ?? properties?.name ?? ""));
                if (code) codes.set(geometry.coordinates.join(), code);
            } else if (geometry.type === "LineString" && properties?.relation != null) {
                (routes.get(properties.relation) ?? routes.set(properties.relation, []).get(properties.relation)!).push(geometry.coordinates);
            }
        }
        const paths: Position[][] = [];
        for (const ways of routes.values()) {
            let path: Position[] = [];
            for (const [i, way] of ways.entries()) {
                const last = path.at(-1)?.join(), next = ways[i + 1];
                if (last && last !== way[0].join() && last !== way.at(-1)!.join()) { paths.push(path); path = []; }
                const reverse = path.length ? last === way.at(-1)!.join()
                    : next && (way[0].join() === next[0].join() || way[0].join() === next.at(-1)!.join());
                path.push(...(reverse ? way.toReversed() : way).slice(path.length ? 1 : 0));
            }
            paths.push(path);
        }
        for (const path of paths) {
            if (path.length && path[0].join() === path.at(-1)!.join()) {
                const first = path.findIndex(point => codes.has(point.join()));
                if (first > 0) path.push(...path.slice(1, first + 1));
            }
            let from = "", segment: Position[] = [];
            for (const [x, y] of path) {
                const to = codes.get(`${x},${y}`);
                if (from) {
                    const [a, b, distance] = segment.at(-1)!;
                    segment.push([x, y, distance + Math.hypot(x - a, y - b)]);
                    if (to && from !== to) {
                        tracks[`${from.split(" ").at(to.startsWith("CG") ? -1 : 0)}-${to.split(" ").at(from.startsWith("CG") ? -1 : 0)}`] ??= segment;
                    }
                }
                if (to) { from = to; segment = [[x, y, 0]]; }
            }
        }
    }
    if (trips) {
        let neighbours: Record<string, string[]> | undefined;
        for (const { stops } of trips) {
            for (let i = 1; i < stops.length; i++) {
                const [from, to] = [stops[i - 1][0], stops[i][0]];
                if (tracks[`${from}-${to}`]) continue;
                if (!neighbours) {
                    neighbours = {};
                    for (const key of Object.keys(tracks)) { const [a, b] = key.split("-"); (neighbours[a] ??= []).push(b); }
                }
                const paths = new Map<string, Position[]>([[from, []]]);
                for (const [code, path] of paths) {
                    if (paths.has(to)) break;
                    for (const end of neighbours[code] ?? []) {
                        if (!paths.has(end)) {
                            paths.set(end, path.concat(tracks[`${code}-${end}`].map(([x, y, d]) => [x, y, d + (path.at(-1)?.[2] ?? 0)])));
                        }
                    }
                }
                if (paths.get(to)?.length) tracks[`${from}-${to}`] = paths.get(to)!;
            }
        }
    }
    return tracks;
}

export function buildTrainFeatures(
    trips: {
        id?: string; start: number; run: number; name: string; lineCode: string;
        stops: readonly (readonly [string, number, number, ...unknown[]])[];
    }[],
    tracks: Record<string, Position[]>, now: number
): Feature[] {
    const features: Feature[] = [];
    for (const { id, start, run, name, lineCode, stops } of trips) {
        const time = now - start;
        if (time < stops[0][1] || time >= stops.at(-1)![1]) continue;
        const i = stops.findIndex(stop => stop[1] > time);
        if (i < 1) continue;
        const [[from, , departure], [to, arrival]] = [stops[i - 1], stops[i]], track = tracks[`${from}-${to}`];
        if (!track?.length) continue;
        const duration = arrival - departure, elapsed = Math.max(0, time - departure), total = track.at(-1)![2];
        const ramp = duration / 2 - Math.sqrt(Math.max(0, duration ** 2 / 4 - total * 111200));
        const distance = elapsed === 0 ? 0 : total / (duration - ramp) * (
            elapsed < ramp ? elapsed ** 2 / (2 * ramp) :
                elapsed > duration - ramp ? duration - ramp - (duration - elapsed) ** 2 / (2 * ramp) : elapsed - ramp / 2
        );
        const end = track.findIndex(point => point[2] > distance);
        if (end < 1) continue;
        const [[x, y, d], [u, v, length]] = [track[end - 1], track[end]], t = (distance - d) / (length - d);
        features.push({
            type: "Feature", ...(id !== undefined && { id }),
            geometry: { type: "Point", coordinates: [x + t * (u - x), y + t * (v - y)] },
            properties: {
                run, name, lineCode, departure: start + departure, arrival: start + arrival,
                bearing: Math.atan2((u - x) * Math.cos(y * Math.PI / 180), v - y) * 180 / Math.PI,
            },
        });
    }
    return features;
}
