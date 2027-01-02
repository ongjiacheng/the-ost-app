import TrainPage from "../components/beta/train/TrainPage";
import { getTrainLine } from "../lib/beta/train/catalog";
import { loadTrainCache } from "../lib/beta/train/cache";
import { loadTrain } from "../server/beta/services.server";
import type { Route } from "./+types/beta.train_.$train";

export function meta({ params }: Route.MetaArgs) {
    const line = getTrainLine(params.train.toUpperCase())?.line;
    return [{
        title: `${line ? line.replace(" MRT ", " ").replace(/ LRT Line$/, " LRT") : "Train Line Not Found"} | One Stop Transport`,
    }];
}

export function loader({ params }: Route.LoaderArgs) {
    return loadTrain(params.train.toUpperCase());
}

export const clientLoader = loadTrainCache;

export default function TrainLine({ loaderData }: Route.ComponentProps) {
    return <TrainPage key={loaderData.line} mode={loaderData.line!.endsWith("LRT") ? "lrt" : "mrt"} data={loaderData} />;
}
