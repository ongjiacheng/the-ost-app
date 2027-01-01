import type { Feature, LineString, Position } from "geojson";
import { slugifyStation } from "./format";
import type { TrainStation } from "./train/types";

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
    maps: { features: Feature[]; stations: TrainStation[]; tracks?: Record<string, Position[]>; directionalTracks?: boolean }[],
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

export function nearestPoint<T extends { coordinate: Position }>([x, y]: Position, points: T[]) {
    const unit = Math.PI / 180;
    let best: T | undefined, min = Infinity;
    for (const point of points) {
        const [u, v] = point.coordinate;
        const distance = Math.sin((v - y) * unit / 2) ** 2
            + Math.cos(y * unit) * Math.cos(v * unit) * Math.sin((u - x) * unit / 2) ** 2;
        if (distance < min) { best = point; min = distance; }
    }
    return best;
}
