export type VolumeClock = { first: number; last: number; wait: number };
export type VolumeVisit = { edge: string; offset: number; board: boolean };

export function buildTrainOffsets(visits: VolumeVisit[], clocks: Record<string, [VolumeClock, VolumeClock]>, day: 0 | 1) {
    if (!visits.length) return null;
    let wait = 0, first = -Infinity, previous = 0;
    const result: { edge: string; offset: number; first: number }[] = [];
    for (const visit of visits) {
        const clock = clocks[visit.edge]?.[day];
        if (!clock || !Number.isFinite(clock.first)) return null;
        if (visit.board) wait += clock.wait;
        const offset = visit.offset + wait;
        first = Math.max(clock.first, first + offset - previous);
        result.push({ edge: visit.edge, offset, first });
        previous = offset;
    }
    return { visits: result, last: clocks[visits[0].edge][day].last };
}

export function addTrainVolume(hours: number[], hour: number, count: number, visit: { offset: number; first: number }, last: number) {
    const start = hour * 3600 + visit.offset + (last >= 86400 && hour * 3600 <= last - 86400 ? 86400 : 0);
    const bucket = Math.floor(Math.max(start, visit.first) / 3600), share = Math.min(count, count * ((bucket + 1) * 3600 - start) / 3600);
    hours[bucket % 24] += share;
    if (share < count) hours[(bucket + 1) % 24] += count - share;
}
