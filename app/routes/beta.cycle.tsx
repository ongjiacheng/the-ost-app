import AMPage from "../components/beta/am/AMPage";
import { useLoaderCache } from "../hooks/useLoaderCache";
import { loadCache } from "../lib/cache";
import { loadCycle } from "../server/am.server";
import type { Route } from "./+types/beta.cycle";

export function meta() { return [{ title: "Cycle | One Stop Transport" }]; }
export function loader() { return loadCycle(); }
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) { return loadCache("cycle", serverLoader); }

export default function Cycle({ loaderData }: Route.ComponentProps) {
    useLoaderCache("cycle", loaderData);
    return <AMPage mode="cycle" videos={loaderData.videos} network={loaderData.network} />;
}
