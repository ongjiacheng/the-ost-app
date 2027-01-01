import { finalizeVolumes, getVolumeCount } from "./counts";
import type { Flow, Mode, NodeRef } from "../transport";
import type { NodeVolume, VolumeData, VolumeFilter, VolumeMeta, VolumeNode } from "./types";

export function buildNodeVolume(
    mode: Mode, anchor: NodeRef,
    data: VolumeData | undefined, meta: Record<string, VolumeMeta> | undefined, filter: VolumeFilter, flow: Flow
): NodeVolume {
    const day = filter.weekday ? 0 : 1, board = Array<number>(24).fill(0), alight = Array<number>(24).fill(0), peers: VolumeNode[] = [];
    const add = (target: number[], counts: number[] | undefined) => {
        for (let i = 1; i < (counts?.length ?? 0); i++) target[counts![0] + i - 1] += counts![i];
    };
    const push = (code: string, count: number, out: boolean) => {
        const info = meta?.[code];
        peers.push({
            id: code, code, codes: info?.codes, name: info?.name ?? code, coordinates: info?.coordinates ?? [],
            boardings: out ? 0 : count, alightings: out ? count : 0, value: count,
        });
    };
    let boardings = 0, alightings = 0;
    if (data) {
        for (const [dest, pair] of Object.entries(data[anchor.code] ?? {})) {
            if (dest === anchor.code) continue;
            add(board, pair[day]);
            const count = getVolumeCount(pair[day], filter);
            boardings += count;
            if (flow === "from" && count > 0) push(dest, count, true);
        }
        for (const [origin, entries] of Object.entries(data)) {
            if (origin === anchor.code || !entries[anchor.code]) continue;
            add(alight, entries[anchor.code][day]);
            const count = getVolumeCount(entries[anchor.code][day], filter);
            alightings += count;
            if (flow === "to" && count > 0) push(origin, count, false);
        }
    }
    const total = flow === "from" ? boardings : alightings;
    peers.sort((a, b) => b.value - a.value);
    if (total) for (const peer of peers) peer.share = peer.value / total;
    const head: VolumeNode = {
        id: anchor.code, code: anchor.code, codes: anchor.codes, name: anchor.name,
        coordinates: anchor.coordinates ?? meta?.[anchor.code]?.coordinates ?? [], boardings, alightings, value: total,
    };
    return {
        ...finalizeVolumes(mode, filter, false, anchor.code, head, flow, [head, ...peers], []),
        hourly: [board.map(v => Math.round(v / filter.days)), alight.map(v => Math.round(v / filter.days))],
    };
}
