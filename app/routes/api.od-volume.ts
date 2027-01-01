import { loadVolume } from "../server/volume/index.server";
import type { Route } from "./+types/api.od-volume";

export function loader({ request }: Route.LoaderArgs) {
    return loadVolume(new URL(request.url).searchParams);
}
