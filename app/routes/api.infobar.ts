import { loadInfobar } from "../server/infobar.server";
import type { Route } from "./+types/api.infobar";

export function action({ request }: Route.ActionArgs) {
    return loadInfobar(request);
}
