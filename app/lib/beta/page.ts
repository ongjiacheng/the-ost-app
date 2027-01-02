import type { To } from "react-router";

function buildPagePath(path: string) {
    return path.startsWith("/") && !path.startsWith("//") && !/^\/(?:beta|api)(?:[/?#]|$)/.test(path)
        ? `/beta${path === "/" ? "" : path}` : path;
}

export function buildPageHref(to: To): To {
    return typeof to === "string" ? buildPagePath(to) : { ...to, ...(to.pathname ? { pathname: buildPagePath(to.pathname) } : {}) };
}
