import AMPage from "../components/am/AMPage";
import CycleMap from "../components/am/CycleMap";
import PCTable from "../components/am/PCTable";
import { useLoaderCache } from "../hooks/useLoaderCache";
import { loadCache } from "../lib/cache";
import { loadCycle } from "../server/am.server";
import type { Route } from "./+types/cycle";

export function meta() { return [{ title: "Cycle | One Stop Transport" }]; }
export function loader() { return loadCycle(); }
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) { return loadCache("cycle", serverLoader); }

export default function Cycle({ loaderData }: Route.ComponentProps) {
    useLoaderCache("cycle", loaderData);
    return (
        <AMPage mode="cycle" videos={loaderData.videos}>
            <CycleMap network={loaderData.network} />
            <PCTable network={loaderData.network} />
        </AMPage>
    );
}
