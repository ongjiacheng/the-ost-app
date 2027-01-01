import type { LoaderFunctionArgs } from "react-router";
import { loadSiteFile } from "../server/site.server";

export function loader({ request }: LoaderFunctionArgs) {
    return loadSiteFile(request);
}

export { loader as action };
