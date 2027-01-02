import { usePageNavigate as useNavigate } from "./usePageNavigate";
import { useMemo, useState } from "react";
import { useLocation, useSearchParams } from "react-router";
import { buildBusBrowse } from "../../lib/beta/bus/catalog";
import { buildBrowseHash } from "../../lib/beta/browse";

export function useBusBrowse() {
    const [search, setSearch] = useState(""), [params, setParams] = useSearchParams(), location = useLocation(), navigate = useNavigate();
    const view = params.get("view") === "package" ? "package" : "type", operator = params.get("operator");
    const browse = useMemo(() => buildBusBrowse(view, operator, buildBrowseHash(location.hash), search), [view, operator, location.hash, search]);
    const change = (next: string) => setParams(prev => {
        const params = new URLSearchParams(prev);
        params.set("view", next);
        return params;
    }, { preventScrollReset: true });
    const select = (name: string) => navigate({
        pathname: location.pathname, search: location.search, hash: name ? encodeURIComponent(`${view}-${name}`) : "",
    }, { preventScrollReset: true });
    return { ...browse, search, setSearch, view, operator, change, select };
}
