import TrainPage from "../components/train/TrainPage";
import { loadTrainCache } from "../lib/train/cache";
import { loadTrain } from "../server/services.server";
import type { Route } from "./+types/lrt";

export const clientLoader = loadTrainCache;

export function loader() { return loadTrain(); }

export function meta() {
    return [{ title: "LRT Stations | One Stop Transport" }];
}

export default function LRT({ loaderData }: Route.ComponentProps) {
    return <TrainPage mode="lrt" data={loaderData} />;
}
