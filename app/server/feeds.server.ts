import { compareNumeric } from "../lib/format";
import { trainLines } from "../lib/train/catalog";
import { fetchDatamall } from "./datamall.server";
import type { BusArrival } from "../lib/bus/types";
import type { TrainCrowd } from "../lib/train/types";

export async function fetchBusArrivals(code: string, service?: string | null): Promise<BusArrival> {
    const params = new URLSearchParams({ BusStopCode: code });
    if (service) params.set("ServiceNo", service);
    const response = await fetchDatamall(`https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival?${params}`);
    if (!response.ok) throw new Response("Failed to fetch bus arrivals", { status: 502 });
    const arrival: BusArrival = await response.json();
    arrival.Services.sort((a, b) => compareNumeric(a.ServiceNo, b.ServiceNo));
    return arrival;
}

let next = 0;

export async function fetchTrainCrowd(lines: string[]) {
    if (!lines.length || lines.some(line => !Object.hasOwn(trainLines, line))) throw new Response("Invalid train line", { status: 400 });
    const now = Date.now();
    const readings = await Promise.all([...new Set(lines.flatMap(line => trainLines[line].crowd))].map(line => {
        const delay = Math.max(0, next - now);
        next = now + delay + 500;
        return new Promise(resolve => setTimeout(resolve, delay))
            .then(() => fetchDatamall(
                `https://datamall2.mytransport.sg/ltaodataservice/PCDRealTime?TrainLine=${line}`, { signal: AbortSignal.timeout(6000) }
            ))
            .then(async response => {
                if (!response.ok) return [];
                const data = await response.json();
                return Array.isArray(data?.value) ? data.value as TrainCrowd[] : [];
            })
            .catch(() => []);
    }));

    const crowd: Record<string, TrainCrowd> = {};
    for (const row of readings.flat()) {
        if (row && ["l", "m", "h"].includes(row.CrowdLevel) && Date.parse(row.StartTime) <= now &&
            Date.parse(row.EndTime) > Date.parse(crowd[row.Station]?.EndTime ?? row.StartTime)) crowd[row.Station] = row;
    }
    return Response.json(crowd, { headers: { "Cache-Control": "no-cache" } });
}
