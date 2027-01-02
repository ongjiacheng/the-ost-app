import TrainPage from "../components/beta/train/TrainPage";
import { loadTrainCache } from "../lib/beta/train/cache";
import { loadTrain } from "../server/beta/services.server";
import type { Route } from "./+types/beta.mrt";

export const clientLoader = loadTrainCache;

export function loader() { return loadTrain(); }

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export default function MRT({ loaderData }: Route.ComponentProps) {
    return <TrainPage mode="mrt" data={loaderData} />;
}
