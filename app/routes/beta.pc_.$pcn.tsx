import { useLocation } from "react-router";
import PCPage from "../components/beta/am/PCPage";
import { useLoaderCache } from "../hooks/useLoaderCache";
import { loadCache } from "../lib/cache";
import { loadPC } from "../server/pc.server";
import type { Route } from "./+types/beta.pc_.$pcn";

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Park Connector Not Found | One Stop Transport" }];
    return [
        { title: `${loaderData.pc.title.replace(/\bPC\b/g, "Park Connector")} | One Stop Transport` },
        { name: "description", content: loaderData.description },
    ];
}

export function loader({ params }: Route.LoaderArgs) { return loadPC(params.pcn); }
export function clientLoader({ params, serverLoader }: Route.ClientLoaderArgs) { return loadCache(`pc:${params.pcn}`, serverLoader); }

export default function ParkConnector({ loaderData, params }: Route.ComponentProps) {
    useLoaderCache(`pc:${params.pcn}`, loaderData);
    return <PCPage key={useLocation().key} data={loaderData} />;
}
