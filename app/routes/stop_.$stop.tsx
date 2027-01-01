import StopPage from "../components/stop/StopPage";
import { useLoaderCache } from "../hooks/useLoaderCache";
import { loadCache } from "../lib/cache";
import { loadStop } from "../server/nodes.server";
import type { Route } from "./+types/stop_.$stop";

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Bus Stop Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.stop.code} ${loaderData.stop.name} | One Stop Transport` }];
}

export function loader({ params }: Route.LoaderArgs) {
    return loadStop(params.stop);
}

export function clientLoader({ params, serverLoader }: Route.ClientLoaderArgs) { return loadCache(`stop:${params.stop}`, serverLoader); }

export default function Stop({ loaderData, params }: Route.ComponentProps) {
    useLoaderCache(`stop:${params.stop}`, loaderData);
    return <StopPage key={params.stop} data={loaderData} />;
}
