import TrainPage from "../components/train/TrainPage";
import { getTrainLine } from "../lib/train/catalog";
import { loadTrainCache } from "../lib/train/cache";
import { loadTrain } from "../server/services.server";
import type { Route } from "./+types/train_.$train";

export function meta({ params }: Route.MetaArgs) {
    return [{
        title: `${(getTrainLine(params.train.toUpperCase())?.line ?? params.train)
            .replace(" MRT ", " ").replace(/ LRT Line$/, " LRT")} | One Stop Transport`,
    }];
}

export function loader({ params }: Route.LoaderArgs) {
    return loadTrain(params.train.toUpperCase());
}

export const clientLoader = loadTrainCache;

export default function TrainLine({ loaderData }: Route.ComponentProps) {
    return <TrainPage key={loaderData.line} mode={loaderData.line!.endsWith("LRT") ? "lrt" : "mrt"} data={loaderData} />;
}
