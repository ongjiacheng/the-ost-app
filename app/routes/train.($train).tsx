import TrainPage from "../components/train/TrainPage";
import { formatTrainLine, getTrainLine, loadTrainCache } from "../lib/train";
import { loadTrain } from "../server/services.server";
import type { Route } from "./+types/train.($train)";

export const clientLoader = loadTrainCache;

export function loader({ params }: Route.LoaderArgs) {
    const key = params.train?.toUpperCase();
    return loadTrain(key === "MRT" || key === "LRT" ? undefined : key);
}

export function meta({ params }: Route.MetaArgs) {
    const key = params.train?.toUpperCase();
    if (!key) return [{ title: "Train Stations | One Stop Transport" }];
    if (key === "MRT" || key === "LRT") return [{ title: `${key} Stations | One Stop Transport` }];
    const line = getTrainLine(key)?.line;
    return [{ title: `${line ? formatTrainLine(line) : "Train Line Not Found"} | One Stop Transport` }];
}

export default function Train({ loaderData, params }: Route.ComponentProps) {
    const key = params.train?.toLowerCase(), mode = key === "mrt" || key === "lrt" ? key : "all";
    return <TrainPage key={loaderData.line ?? mode} mode={mode} data={loaderData} />;
}
