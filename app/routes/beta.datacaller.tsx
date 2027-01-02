import DataCallerPage from "../components/beta/datacaller/DataCallerPage";
import { loadUpdates } from "../server/updates.server";
import type { Route } from "./+types/beta.datacaller";

export function meta() { return [{ title: "DataCaller | One Stop Transport" }]; }
export function loader() { return loadUpdates(); }

export default function DataCaller({ loaderData }: Route.ComponentProps) {
    return <DataCallerPage updated={loaderData} />;
}
