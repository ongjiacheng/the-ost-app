import { fetchTrainRealtime } from "../server/feeds.server";
import type { Route } from "./+types/api.train-realtime";

export function loader({ request }: Route.LoaderArgs) {
    return fetchTrainRealtime(new URL(request.url).searchParams.getAll("Line"));
}
