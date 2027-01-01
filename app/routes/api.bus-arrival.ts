import { fetchBusArrivals } from "../server/feeds.server";
import type { Route } from "./+types/api.bus-arrival";

export async function loader({ request }: Route.LoaderArgs) {
    const params = new URL(request.url).searchParams;
    const code = params.get("BusStopCode");
    if (!code) throw new Response("Missing bus stop code", { status: 400 });
    return fetchBusArrivals(code, params.get("ServiceNo"));
}
