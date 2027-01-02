import StopPage from "../components/beta/stop/StopPage";
import { useLoaderCache } from "../hooks/beta/useLoaderCache";
import { loadCache } from "../lib/beta/cache";
import { loadStop } from "../server/beta/nodes.server";
import type { Route } from "./+types/beta.stop_.$stop";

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
