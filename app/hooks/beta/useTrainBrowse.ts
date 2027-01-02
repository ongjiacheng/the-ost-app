import { usePageNavigate as useNavigate } from "./usePageNavigate";
import { useMemo, useState } from "react";
import { serviceHref } from "../../lib/transport";
import { buildTrainBrowse, getTrainLines } from "../../lib/beta/train/catalog";

export function useTrainBrowse(lrt: boolean, line?: string) {
    const [search, setSearch] = useState(""), navigate = useNavigate();
    const groups = useMemo(() => buildTrainBrowse(lrt, line, search), [lrt, line, search]);
    const scope = useMemo(() => getTrainLines(lrt), [lrt]);
    const select = (id: string) => {
        if (id === (line ?? "all")) return;
        navigate(id === "all" ? (lrt ? "/lrt" : "/mrt") : serviceHref({ mode: "train", code: id }), { preventScrollReset: true });
    };
    return { search, setSearch, groups, scope, select };
}
