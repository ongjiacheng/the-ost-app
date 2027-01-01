import TrainPage from "../components/train/TrainPage";
import { loadTrainCache } from "../lib/train/cache";
import { loadTrain } from "../server/services.server";
import type { Route } from "./+types/mrt";

export const clientLoader = loadTrainCache;

export function loader() { return loadTrain(); }

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export default function MRT({ loaderData }: Route.ComponentProps) {
    return <TrainPage mode="mrt" data={loaderData} />;
}
