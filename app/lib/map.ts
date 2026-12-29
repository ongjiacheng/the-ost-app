import { slugifyStation } from "./format";
import { lightTrainLines, separateStations, trainLineMap, trainLines } from "./train";

import type { Feature, FeatureCollection, LineString, Position } from "geojson";
import type * as maplibre from "maplibre-gl";
import type { StopIndexType, TrainStationType } from "../types";

const base = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;"
    + "width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;line-height:1.5";
export const popupStyle = "max-width:200px;font-size:12px;line-height:1.2;color:#222;white-space:pre-line;text-align:center";

export function createStopCaplet(code: string) {
    const caplet = document.createElement("strong");
    caplet.style.cssText = `${base};border-radius:4px;margin-right:4px;background:#A1D242;color:#222`;
    caplet.textContent = code;
    return caplet;
}

export function createStationCaplet(codes: string) {
    const ids = codes.trim().split(/\s+/).filter(Boolean);
    const joined = ids.length > 1 && !ids.every(id => separateStations.has(id));
    return ids.map((id, i) => {
        const caplet = document.createElement("strong");
        caplet.textContent = id.replace(/^([A-Z]{2})(?=\d)/, "$1 ");
        const prefix = id.slice(0, 2);
        const radius = !joined ? "0.375em / 50%"
            : i === 0 ? "0.375em 0 0 0.375em / 50% 0 0 50%"
                : i === ids.length - 1 ? "0 0.375em 0.375em 0 / 0 50% 50% 0" : "0";
        if (trainLineMap[prefix]) caplet.style.cssText = [
            `${base};white-space:nowrap;border-radius:${radius};margin-right:${!joined || i === ids.length - 1 ? "4px" : "1px"}`,
            `background:${trainLineMap[prefix].light};color:${lightTrainLines.has(prefix) ? "#222" : "#FFF"}`,
        ].join(";");
        return caplet;
    });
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
        ctx.clearRect(-14, -14, 28, 28);
        ctx.fillStyle = trainLineMap[code][mode];
        ctx.fill();
        ctx.stroke();
        map.addImage(`train-${code}`, ctx.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
    }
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
        ctx.fillStyle = key === "stop" ? "#A1D242" : trainLineMap[prefix]?.light ?? fallback;
        ctx.fill();
        ctx.fillStyle = key === "stop" || lightTrainLines.has(prefix) ? "#222" : "#FFF";
        ctx.fillText(String(code).replace(/^([A-Z]{2})(?=\d)/, "$1 "), 75, 30, 134);
        map.addImage(`${key}-${code}`, ctx.getImageData(0, 0, 150, 60), { pixelRatio: 4 });
    }
}

export function buildStopNetwork(
    stop: Pick<StopIndexType, "code" | "name" | "coordinates">, nearby: StopIndexType["nearby"], stations: StopIndexType["stations"],
    routes: StopIndexType["routes"], maps: Map<string, FeatureCollection<LineString> | null>
): FeatureCollection {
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
    const [longitude, latitude] = stop.coordinates;
    for (const { service, direction, distance: mileage, origin, endpoint } of routes) {
        const segments = (maps.get(service)?.features ?? [])
            .filter(feature => Number(feature.properties?.direction) === direction)
            .map(feature => feature.geometry.coordinates).filter(list => list.length > 1);
        const target = mileage / 111.32;
        let distance = 0, best = Infinity, split = 0, point: number[] = [], start = endpoint === "end" ? segments.length : 0;
        for (const [index, list] of segments.entries()) {
            const [x, y] = segments[index - 1]?.at(-1) ?? origin;
            const last = list.at(-1)!;
            if (Math.hypot(last[0] - x, last[1] - y) < Math.hypot(list[0][0] - x, list[0][1] - y)) list.reverse();
            if (endpoint) continue;
            for (let i = 1; i < list.length; i++) {
                const [lng, lat] = list[i - 1];
                const dx = list[i][0] - lng, dy = list[i][1] - lat, len = Math.hypot(dx, dy);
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
            const list = segments[start];
            segments.splice(start, 1, [...list.slice(0, split), point], [point, ...list.slice(split)]);
            start++;
        }
        for (const [index, coordinates] of segments.entries()) {
            features.push({
                type: "Feature", geometry: { type: "LineString", coordinates },
                properties: { service, name: `Bus ${service}`, beforeStop: index < start },
            });
        }
    }
    return { type: "FeatureCollection", features };
}

export function buildStationNetwork(
    current: string, exits: { code: string; coordinates: Position }[], stops: { code: string; name: string; coordinates: Position }[],
    segments: Feature[], locations: Map<string, { coordinates: Position; lineCode: string }>, lookup: Map<string, TrainStationType[]>
): FeatureCollection {
    const features: Feature[] = [
        ...exits.map(({ code, coordinates }): Feature => ({ type: "Feature", geometry: { type: "Point", coordinates }, properties: { exit: code } })),
        ...segments,
        ...stops.map((stop): Feature => ({
            type: "Feature", geometry: { type: "Point", coordinates: stop.coordinates }, properties: { stop: stop.code, name: stop.name },
        })),
    ];
    for (const [slug, rows] of lookup) {
        if (slug === current) continue;
        const ids = [...new Set(rows.flatMap(row => row.code.split(" ")))];
        for (const code of ids) {
            const point = locations.get(code);
            if (!point) continue;
            const shared = ids.filter(id => locations.get(id)?.coordinates.join() === point.coordinates.join());
            features.push({
                type: "Feature", geometry: { type: "Point", coordinates: point.coordinates },
                properties: {
                    station: code, slug, stationCodes: ids.join(" "), name: rows[0].english, lineCode: point.lineCode,
                    offset: [0, (shared.indexOf(code) - (shared.length - 1) / 2) * 24],
                },
            });
        }
    }
    return { type: "FeatureCollection", features };
}

export function buildTrainNetwork(
    line: string, features: Feature[], group: TrainStationType[] | undefined, lookup: Map<string, TrainStationType[]>
): Feature[] {
    const prefix = trainLines[line].prefixes[0];
    return features.map(({ properties, geometry }) => {
        if (geometry.type === "LineString") return { type: "Feature", geometry, properties: { line, lineCode: prefix } };
        const name: string = properties?.["name:en"] ?? properties?.name ?? "";
        const slug = geometry.type === "Point" ? slugifyStation(name) : undefined;
        const matches = (slug ? lookup.get(slug) : undefined) ?? [];
        return {
            type: "Feature", geometry,
            properties: {
                line, lineCode: prefix, name, slug: matches.length ? slug : undefined,
                stationCodes: matches.map(s => s.code).join(" "), stationName: matches[0]?.english,
                code: matches.find(s => group?.includes(s))?.code.split(" ")[0],
            },
        };
    });
}

export function buildTrainTracks(features: Feature[], list: TrainStationType[]) {
    const codes = new Map<string, string>();
    const routes = new Map<number, Position[][]>();
    const tracks: Record<string, Position[]> = {};
    const names = new Map(list.map(station => [slugifyStation(station.english), station.code]));
    for (const { geometry, properties } of features) {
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
    return tracks;
}

export function fillTrainTracks(tracks: Record<string, Position[]>, trips: { stops: readonly (readonly [string, ...unknown[]])[] }[]) {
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

export function interpolateTrainLocation(
    stops: readonly (readonly [string, number, number, ...unknown[]])[], tracks: Record<string, Position[]>, time: number
): { coordinates: [number, number]; bearing: number; departure: number; arrival: number } | null {
    if (time < stops[0][1] || time >= stops.at(-1)![1]) return null;
    const i = stops.findIndex(stop => stop[1] > time);
    if (i < 1) return null;
    const [[from, , departure], [to, arrival]] = [stops[i - 1], stops[i]];
    const track = tracks[`${from}-${to}`];
    if (!track?.length) return null;
    const duration = arrival - departure, elapsed = Math.max(0, time - departure), total = track.at(-1)![2];
    const ramp = duration / 2 - Math.sqrt(Math.max(0, duration ** 2 / 4 - total * 111200));
    const distance = elapsed === 0 ? 0 : total / (duration - ramp) * (
        elapsed < ramp ? elapsed ** 2 / (2 * ramp) :
            elapsed > duration - ramp ? duration - ramp - (duration - elapsed) ** 2 / (2 * ramp) : elapsed - ramp / 2
    );
    const end = track.findIndex(point => point[2] > distance);
    if (end < 1) return null;
    const [[x, y, d], [u, v, length]] = [track[end - 1], track[end]];
    const t = (distance - d) / (length - d);
    return {
        coordinates: [x + t * (u - x), y + t * (v - y)],
        bearing: Math.atan2((u - x) * Math.cos(y * Math.PI / 180), v - y) * 180 / Math.PI,
        departure, arrival,
    };
}
