import type { To } from "react-router";

export function buildPageHref(to: To): To {
    if (typeof to !== "string") return to.pathname ? { ...to, pathname: buildPageHref(to.pathname) as string } : to;
    return to.startsWith("/") && !to.startsWith("//") && !/^\/(?:beta|api)(?:[/?#]|$)/.test(to) ? `/beta${to === "/" ? "" : to}` : to;
}
