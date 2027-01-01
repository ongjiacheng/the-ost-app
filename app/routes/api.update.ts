import { runUpdate } from "../server/updates.server";
import type { Route } from "./+types/api.update";

export function action({ request }: Route.ActionArgs) {
    return runUpdate(request);
}

export { action as loader };
