import { loadPageView } from "../server/analytics.server";
import type { Route } from "./+types/api.page-view";

export function action({ request }: Route.ActionArgs) { return loadPageView(request); }
