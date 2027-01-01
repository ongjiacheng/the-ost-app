import type { Position } from "geojson";
import { finalizeVolumes, getVolumeCount, toPercent } from "./counts";
import type { BusCall } from "../bus/types";
import type { Flow } from "../transport";
import type { VolumeData, VolumeFilter, VolumeMap, VolumeNode, VolumeSegment } from "./types";

export function buildBusVolume(
    route: BusCall[], paths: Position[][], data: VolumeData | undefined, filter: VolumeFilter,
    selected: number | null, flow: Flow, capacity?: [number[], number[]]
): VolumeMap {
    const day = filter.weekday ? 0 : 1, focused = selected !== null && selected >= 0 && selected < route.length;
    const nodes: VolumeNode[] = route.map(({ id, code, name, coordinates }) => ({
        id, code, name, coordinates, boardings: 0, alightings: 0, value: 0,
    }));
    const loads = Array<number>(route.length).fill(0);
    if (data) {
        if (!focused) {
            for (let i = 0; i < route.length; i++) {
                const row = data[route[i].code];
                if (!row) continue;
                for (let j = i + 1; j < route.length; j++) {
                    const count = getVolumeCount(row[route[j].code]?.[day], filter);
                    if (!count) continue;
                    nodes[i].boardings += count;
                    nodes[j].alightings += count;
                    loads[i] += count;
                    loads[j] -= count;
                }
            }
            for (const node of nodes) node.value = node.boardings + node.alightings;
        } else if (flow === "from") {
            const row = data[route[selected].code];
            let total = 0;
            for (let j = selected + 1; j < route.length; j++) {
                const count = getVolumeCount(row?.[route[j].code]?.[day], filter);
                nodes[j].value = count;
                total += count;
                loads[selected] += count;
                loads[j] -= count;
            }
            nodes[selected].boardings = nodes[selected].value = total;
            if (total) for (let j = selected + 1; j < route.length; j++) nodes[j].share = nodes[j].value / total;
        } else {
            let total = 0;
            for (let i = 0; i < selected; i++) {
                const count = getVolumeCount(data[route[i].code]?.[route[selected].code]?.[day], filter);
                nodes[i].value = count;
                total += count;
                loads[i] += count;
                loads[selected] -= count;
            }
            nodes[selected].alightings = nodes[selected].value = total;
            if (total) for (let i = 0; i < selected; i++) nodes[i].share = nodes[i].value / total;
        }
    }
    for (let i = 1; i < loads.length; i++) loads[i] += loads[i - 1];
    const percent = Boolean(!focused && capacity);
    const cap = percent ? getVolumeCount(capacity![day], { day: filter.day, hour: filter.hour }) : 0;
    const segments: VolumeSegment[] = route.slice(0, -1).map((stop, i) => ({
        from: stop.code, to: route[i + 1].code, fromName: stop.name, toName: route[i + 1].name,
        coordinates: paths[i] ?? [stop.coordinates, route[i + 1].coordinates],
        forward: loads[i], backward: 0, value: loads[i], ...(percent ? { pct: toPercent(loads[i], cap) } : {}),
    }));
    return finalizeVolumes("bus", filter, percent, focused ? selected : null, focused ? nodes[selected] : undefined, flow, nodes, segments);
}
