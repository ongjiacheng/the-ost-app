import { Storage } from "@google-cloud/storage";
import { buildCrowdForecast } from "./api.update";
import stations from "../assets/stations.json";
import { crowdLines, stationLines } from "../constants";

import type { TrainCrowdType } from "../types";
import type { Route } from "./+types/api.train-crowd";

const codes = stations.flatMap(group => group.stations.map(row => row.code.split(" ")[0]));
const live = new Map<string, { until: number; readings: Promise<TrainCrowdType[]> }>();
let nextRequest = 0;

export async function loader({ request }: Route.LoaderArgs) {
    const params = new URL(request.url).searchParams;
    if (params.has("forecast")) return Response.json(await buildCrowdForecast(new Storage().bucket("the-ost-app")), {
        headers: { "Cache-Control": "no-cache" }
    });
    const lines = params.getAll("TrainLine");
    if (!lines.length || lines.some(line => !Object.hasOwn(crowdLines, line)))
        throw new Response("Invalid train line", { status: 400 });
    const now = Date.now();
    const until = now + 600_000 - now % 600_000;
    const readings = await Promise.all([...new Set(lines.flatMap(line => crowdLines[line]))].map(line => {
        const cached = live.get(line);
        if (cached && cached.until > now) return cached.readings;
        const delay = Math.max(0, nextRequest - now);
        nextRequest = now + delay + 350;
        const readings = new Promise(resolve => setTimeout(resolve, delay))
            .then(() => fetch(`https://datamall2.mytransport.sg/ltaodataservice/PCDRealTime?TrainLine=${line}`, {
                headers: { AccountKey: process.env.DATAMALL_API_KEY!, accept: "application/json" },
                signal: AbortSignal.timeout(6000)
            }))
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
        if (row && ["l", "m", "h"].includes(row.CrowdLevel) && Date.parse(row.StartTime) <= now && Date.parse(row.EndTime) > now - 600_000)
            crowd[row.Station] = row;
    }
    const selected = params.getAll("Station");
    const missing = codes.filter(code => !crowd[code] && lines.includes(stationLines[code.slice(0, 2)]) && (!selected.length || selected.includes(code)));
    if (missing.length) {
        const forecast = await buildCrowdForecast(new Storage().bucket("the-ost-app")).catch(() => null);
        if (forecast) {
            const midnight = Date.parse(`${forecast.date}T00:00:00+08:00`);
            const slot = Math.floor((Date.now() - midnight) / 1_800_000);
            const start = midnight + slot * 1_800_000 + 28_800_000;
            for (const code of missing) {
                const level = forecast.stations[code]?.[slot];
                if (!level || level === "NA") continue;
                crowd[code] = {
                    Station: code, CrowdLevel: level,
                    StartTime: new Date(start).toISOString().slice(0, 19) + "+08:00",
                    EndTime: new Date(start + 1_800_000).toISOString().slice(0, 19) + "+08:00"
                };
            }
        }
    }
    return Response.json(crowd, { headers: { "Cache-Control": "no-cache" } });
}
