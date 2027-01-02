import { useCallback } from "react";
import { useNavigate, type NavigateFunction, type NavigateOptions, type To } from "react-router";
import { buildPageHref } from "../../lib/beta/page";

export function usePageNavigate(): NavigateFunction {
    const navigate = useNavigate();
    return useCallback((to: To | number, options?: NavigateOptions) => typeof to === "number"
        ? navigate(to) : navigate(buildPageHref(to), options), [navigate]);
}
