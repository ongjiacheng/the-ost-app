import { usePageNavigate as useNavigate } from "./usePageNavigate";
import { useState } from "react";
import { useLocationSearch } from "./useLocationSearch";
import { useSearch } from "./useSearch";

export function useHomeSearch() {
    const navigate = useNavigate(), { options, status, load } = useSearch();
    const [search, setSearch] = useState(""), [open, setOpen] = useState(false);
    const location = useLocationSearch(load, () => setOpen(true));
    const show = () => { setOpen(true); void load(); };
    const close = () => setOpen(false);
    const select = (option: { to: string } | null) => { if (option) navigate(option.to); };
    return { ...location, options, status, search, setSearch, open, show, close, select };
}
