import type { ClientLoaderFunctionArgs } from "react-router";
import { GTFS_TTL, getCache, loadCache } from "../cache";
import { trainLines } from "./catalog";
import type { loadTrain } from "../../../server/beta/services.server";

type TrainData = Awaited<ReturnType<typeof loadTrain>>;

export async function loadTrainCache({ params, serverLoader }: ClientLoaderFunctionArgs): Promise<TrainData> {
    const line = params.train?.toUpperCase(), all = line ? getCache<TrainData>("train:ALL") : undefined;
    if (line && all?.lines[line]) {
        return {
            network: all.lines[line], line, tracks: all.tracks, lines: all.lines,
            trips: all.trips.filter(trip => trip.lineCode === trainLines[line].prefixes[0]),
        };
    }
    return loadCache(`train:${line ?? "ALL"}`, () => serverLoader() as Promise<TrainData>, GTFS_TTL);
}
