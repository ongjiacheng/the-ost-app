import TrainPage from "../components/beta/train/TrainPage";
import { loadTrainCache } from "../lib/beta/train/cache";
import { loadTrain } from "../server/beta/services.server";
import type { Route } from "./+types/beta.lrt";

export const clientLoader = loadTrainCache;

export function loader() { return loadTrain(); }

export function meta() {
    return [{ title: "LRT Stations | One Stop Transport" }];
}

export default function LRT({ loaderData }: Route.ComponentProps) {
    return <TrainPage mode="lrt" data={loaderData} />;
}
