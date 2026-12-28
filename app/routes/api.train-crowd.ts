import { lines as rail } from "../constants";
import { fetchDatamall } from "../server/datamall";

import type { TrainCrowdType } from "../types";
import type { Route } from "./+types/api.train-crowd";

const live = new Map<string, { until: number; readings: Promise<TrainCrowdType[]> }>();

export async function loader({ request }: Route.LoaderArgs) {
    const lines = new URL(request.url).searchParams.getAll("Line");
    if (!lines.length || lines.some(line => !Object.hasOwn(rail, line)))
        throw new Response("Invalid train line", { status: 400 });
    const now = Date.now();
    const until = now + 600_000 - now % 600_000;
    const readings = await Promise.all([...new Set(lines.flatMap(line => rail[line].crowd))].map(line => {
        const cached = live.get(line);
        if (cached && cached.until > now) return cached.readings;
        const readings = fetchDatamall(`https://datamall2.mytransport.sg/ltaodataservice/PCDRealTime?TrainLine=${line}`, {
            signal: AbortSignal.timeout(6000),
        })
            .then(async response => {
                const data = response.ok && await response.json();
                return Array.isArray(data?.value) ? data.value as TrainCrowdType[] : [];
            })
            .catch(() => []);
        live.set(line, { until, readings });
        return readings;
    }));

    const crowd: Record<string, TrainCrowdType> = {};
    for (const row of readings.flat()) {
        if (row && ["l", "m", "h"].includes(row.CrowdLevel) && Date.parse(row.StartTime) <= now &&
            Date.parse(row.EndTime) > Date.parse(crowd[row.Station]?.EndTime ?? row.StartTime))
            crowd[row.Station] = row;
    }
    return Response.json(crowd, { headers: { "Cache-Control": "no-cache" } });
}
