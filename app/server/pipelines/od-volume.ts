import { Readable } from "node:stream";
import csv from "csv-parser";
import { unzipSync } from "fflate";

import { fetchDatamall } from "../datamall";
import { saveJson, type Bucket } from "../storage";

import type { VolumeMapType, VolumeModeType, VolumePeriodsType } from "../../types";

async function parseVolume(bytes: Uint8Array, zipped: boolean): Promise<VolumeMapType> {
    let data = bytes;
    if (zipped) {
        const files = unzipSync(bytes), key = Object.keys(files).find(name => name.toLowerCase().endsWith(".csv"));
        if (!key) throw new Error("No CSV file found in archive.");
        data = files[key];
    }
    const stream = Readable.from((function* () {
        for (let i = 0; i < data.length; i += 65536) yield Buffer.from(data.subarray(i, i + 65536));
    })()).pipe(csv({ mapHeaders: ({ header }) => header.trim().replace(/^\uFEFF/, ""), mapValues: ({ value }) => value.trim() }));
    const raw: Record<string, Record<string, [number[], number[]]>> = {};
    for await (const row of stream) {
        const origin = row.ORIGIN_PT_CODE, dest = row.DESTINATION_PT_CODE;
        if (!origin || !dest) continue;
        ((raw[origin] ??= {})[dest] ??= [Array(24).fill(0), Array(24).fill(0)])[Number(row.DAY_TYPE !== "WEEKDAY")][Number(row.TIME_PER_HOUR)] =
            Number(row.TOTAL_TRIPS);
    }
    const trim = (hours: number[]) => {
        const start = hours.findIndex(count => count !== 0);
        return start === -1 ? [] : [start, ...hours.slice(start, hours.findLastIndex(count => count !== 0) + 1)];
    };
    const od: VolumeMapType = {};
    for (const [origin, dests] of Object.entries(raw)) {
        od[origin] = {};
        for (const [dest, days] of Object.entries(dests)) od[origin][dest] = [trim(days[0]), trim(days[1])];
    }
    return od;
}

async function loadPeriods(bucket: Bucket): Promise<VolumePeriodsType> {
    try {
        const [raw] = await bucket.file("pv/periods.json").download();
        const data = JSON.parse(raw.toString()) as Partial<VolumePeriodsType>;
        return { bus: data.bus ?? [], train: data.train ?? [] };
    } catch { return { bus: [], train: [] }; }
}

async function saveVolumes(bucket: Bucket, items: { mode: VolumeModeType; period: string; od: VolumeMapType }[], emit?: (message: string) => void) {
    const opts = { contentType: "application/json", cacheControl: "public, max-age=86400" };
    const uploads: [string, VolumeMapType][] = [], periods = await loadPeriods(bucket);
    for (const { mode, period, od } of items) {
        if (mode === "train") uploads.push([`pv/train/${period}.json`, od]);
        else {
            const shards: Record<string, VolumeMapType> = {};
            for (const [origin, dests] of Object.entries(od)) {
                for (const [dest, pair] of Object.entries(dests)) ((shards[`${origin[0]}-${dest[0]}`] ??= {})[origin] ??= {})[dest] = pair;
            }
            for (const [tile, data] of Object.entries(shards)) uploads.push([`pv/bus/${period}/${tile}.json`, data]);
        }
        periods[mode] = [...new Set([...periods[mode], period])].sort();
    }
    let saved = 0;
    const total = uploads.length + 1;
    emit?.(`Uploading (0/${total})...`);
    for (let i = 0; i < uploads.length; i += 20) {
        await Promise.all(uploads.slice(i, i + 20).map(async ([path, data]) => {
            await saveJson(bucket, path, data, opts);
            emit?.(`Uploading (${++saved}/${total})...`);
        }));
    }
    await saveJson(bucket, "pv/periods.json", periods, { contentType: "application/json" });
    emit?.(`Uploading (${++saved}/${total})...`);
}

export async function uploadVolumes(bucket: Bucket, files: File[], emit?: (message: string) => void): Promise<string> {
    const items: { mode: VolumeModeType; period: string; od: VolumeMapType }[] = [];
    for (const file of files) {
        const match = file.name.match(/^origin_destination_(bus|train)_(\d{6})\.csv$/i);
        if (!match) throw new Error("Invalid passenger volume upload.");
        items.push({
            mode: match[1].toLowerCase() as VolumeModeType, period: match[2],
            od: await parseVolume(new Uint8Array(await file.arrayBuffer()), false),
        });
    }
    await saveVolumes(bucket, items, emit);
    return items.length === 1 ? `Uploaded ${items[0].mode} volume for ${items[0].period}.` : `Uploaded ${items.length} passenger volume files.`;
}

export async function buildVolumes(
    bucket: Bucket, mode: VolumeModeType, emit?: (message: string) => void, download?: (url: string) => void
): Promise<string> {
    const endpoint = mode === "bus" ? process.env.DATAMALL_PV_BUS_URL! : process.env.DATAMALL_PV_TRAIN_URL!;
    const existing = new Set((await loadPeriods(bucket))[mode]), now = new Date(Date.now() + 8 * 3600_000);
    const pending = [4, 3, 2, 1].map(offset => {
        const date = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - offset, 1));
        return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
    }).filter(period => Number(period.slice(4)) % 3 === 0 && !existing.has(period));
    const items: { mode: VolumeModeType; period: string; od: VolumeMapType }[] = [];
    if (pending.length) {
        let loaded = 0;
        emit?.(`Downloading (0/${pending.length})...`);
        for (const period of pending) {
            const url = new URL(endpoint);
            url.searchParams.set("Date", period);
            const response = await fetchDatamall(url), value = response.ok ? (await response.json())?.value?.[0] : undefined;
            const link: string | undefined = value?.Link ?? value?.link;
            if (link) {
                const zip = await fetch(link);
                if (!zip.ok) throw new Error(`Failed to download ${mode} volume ${period}.`);
                download?.(link);
                items.push({ mode, period, od: await parseVolume(new Uint8Array(await zip.arrayBuffer()), true) });
            }
            emit?.(`Downloading (${++loaded}/${pending.length})...`);
        }
    }
    if (!items.length) return `${mode === "bus" ? "Bus" : "Train"} volumes already up to date.`;
    await saveVolumes(bucket, items, emit);
    return `Updated ${mode} volumes (${items.map(item => item.period).join(", ")}).`;
}
