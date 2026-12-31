import { trainLines } from "../lib/train";
import { fetchDatamall } from "../server/datamall";

import type { TrainCrowdType } from "../types";
import type { Route } from "./+types/api.train-crowd";

let next = 0;

export async function loader({ request }: Route.LoaderArgs) {
    const lines = new URL(request.url).searchParams.getAll("Line");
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
                return Array.isArray(data?.value) ? data.value as TrainCrowdType[] : [];
            })
            .catch(() => []);
    }));

    const crowd: Record<string, TrainCrowdType> = {};
    for (const row of readings.flat()) {
        if (row && ["l", "m", "h"].includes(row.CrowdLevel) && Date.parse(row.StartTime) <= now &&
            Date.parse(row.EndTime) > Date.parse(crowd[row.Station]?.EndTime ?? row.StartTime)) crowd[row.Station] = row;
    }
    return Response.json(crowd, { headers: { "Cache-Control": "no-cache" } });
}
