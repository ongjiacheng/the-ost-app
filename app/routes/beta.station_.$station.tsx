import StationPage from "../components/beta/station/StationPage";
import { useLoaderCache } from "../hooks/beta/useLoaderCache";
import { GTFS_TTL, loadCache } from "../lib/beta/cache";
import { loadStation } from "../server/beta/nodes.server";
import type { Route } from "./+types/beta.station_.$station";

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Station Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.station.codes.join(" ")} ${loaderData.station.name} | One Stop Transport` }];
}

export function loader({ params }: Route.LoaderArgs) {
    return loadStation(params.station);
}

export function clientLoader({ params, serverLoader }: Route.ClientLoaderArgs) {
    return loadCache(`station:${params.station}`, serverLoader, GTFS_TTL);
}

export default function Station({ loaderData, params }: Route.ComponentProps) {
    useLoaderCache(`station:${params.station}`, loaderData, GTFS_TTL);
    return <StationPage key={params.station} data={loaderData} />;
}
