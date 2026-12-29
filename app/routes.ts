import { route, type RouteConfig } from "@react-router/dev/routes";
import { flatRoutes } from "@react-router/fs-routes";

export default [
    ...await flatRoutes(),
    route("sitemap.txt", "routes/api.update.ts", { id: "sitemap" }),
    route("index.json", "routes/api.update.ts", { id: "site-index" }),
] satisfies RouteConfig;
