import { useLocation } from "react-router";
import BusPage from "../components/beta/bus/BusPage";
import { useLoaderCache } from "../hooks/beta/useLoaderCache";
import { loadCache } from "../lib/beta/cache";
import { loadBus } from "../server/beta/services.server";
import type { Route } from "./+types/beta.bus_.$bus";

export function meta({ loaderData, location }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Bus Service Not Found | One Stop Transport" }];
    const dir = Number(new URLSearchParams(location.search).get("direction"));
    return [
        { title: [loaderData.pack?.operator, loaderData.category, `Bus Service ${loaderData.code} | One Stop Transport`].filter(Boolean).join(" ") },
        { name: "description", content: loaderData.descriptions[dir] ?? loaderData.description },
    ];
}

export function loader({ params }: Route.LoaderArgs) {
    return loadBus(params.bus);
}

export function clientLoader({ params, serverLoader }: Route.ClientLoaderArgs) { return loadCache(`bus:${params.bus}`, serverLoader); }

export default function Bus({ loaderData, params }: Route.ComponentProps) {
    useLoaderCache(`bus:${params.bus}`, loaderData);
    return <BusPage key={params.bus + useLocation().search} data={loaderData} />;
}
