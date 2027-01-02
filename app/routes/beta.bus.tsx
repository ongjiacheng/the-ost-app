import BusIndex from "../components/beta/bus/BusIndex";
import { useLoaderCache } from "../hooks/beta/useLoaderCache";
import { loadCache } from "../lib/beta/cache";
import { loadBusIndex } from "../server/beta/services.server";
import type { Route } from "./+types/beta.bus";

export function meta() { return [{ title: "Bus Services | One Stop Transport" }]; }

export function loader() {
    return loadBusIndex();
}

export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) { return loadCache("bus", serverLoader); }

export default function Buses({ loaderData }: Route.ComponentProps) {
    useLoaderCache("bus", loaderData);
    return <BusIndex data={loaderData} />;
}
