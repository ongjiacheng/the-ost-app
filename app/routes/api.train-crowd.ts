import { fetchTrainCrowd } from "../server/feeds.server";
import type { Route } from "./+types/api.train-crowd";

export function loader({ request }: Route.LoaderArgs) {
    return fetchTrainCrowd(new URL(request.url).searchParams.getAll("Line"));
}
