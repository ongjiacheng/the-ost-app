import { route, type RouteConfig } from "@react-router/dev/routes";
import { flatRoutes } from "@react-router/fs-routes";

export default [
    ...await flatRoutes(),
    route("sitemap.txt", "resources/site.ts", { id: "sitemap" }),
    route("index.json", "resources/site.ts", { id: "site-index" }),
] satisfies RouteConfig;
