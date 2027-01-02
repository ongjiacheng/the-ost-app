import AMPage from "../components/beta/am/AMPage";
import { useLoaderCache } from "../hooks/beta/useLoaderCache";
import { loadCache } from "../lib/beta/cache";
import { loadWalk } from "../server/am.server";
import type { Route } from "./+types/beta.walk";

export function meta() { return [{ title: "Walk | One Stop Transport" }]; }
export function loader() { return loadWalk(); }
export function clientLoader({ serverLoader }: Route.ClientLoaderArgs) { return loadCache("walk", serverLoader); }

export default function Walk({ loaderData }: Route.ComponentProps) {
    useLoaderCache("walk", loaderData);
    return <AMPage mode="walk" videos={loaderData.videos} />;
}
