import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, type NavigateFunction, type NavigateOptions, type To } from "react-router";
import { buildPageHref } from "../../lib/beta/page";
import { useLocationSearch } from "../useLocationSearch";
import { useSearch } from "../useSearch";
import type { PlaybackStatus } from "../../lib/video";

export function usePageNavigate(): NavigateFunction {
    const navigate = useNavigate();
    return useCallback((to: To | number, options?: NavigateOptions) => typeof to === "number"
        ? navigate(to) : navigate(buildPageHref(to), options), [navigate]);
}

export function usePlaybackScroll(calls: unknown[], statuses: PlaybackStatus[], target?: number) {
    const container = useRef<HTMLDivElement>(null), playing = statuses.findIndex(status => status === "current" || status === "next");
    const index = playing < 0 ? target : playing;
    useEffect(() => {
        if (!container.current) return;
        const row = container.current.querySelector("tr[data-active]");
        const head = container.current.querySelector("thead")?.getBoundingClientRect().height ?? 0;
        container.current.scrollTop = row
            ? container.current.scrollTop + row.getBoundingClientRect().top - container.current.getBoundingClientRect().top - head : 0;
    }, [index, calls]);
    return { container, index };
}

export function useWrapped(active: boolean) {
    const ref = useRef<HTMLDivElement>(null), [wrapped, setWrapped] = useState(false);
    useEffect(() => {
        const node = ref.current;
        if (!active || !node) return;
        const observer = new ResizeObserver(() => {
            const first = node.firstElementChild, last = node.lastElementChild;
            setWrapped(Boolean(first && last && first !== last && last.getBoundingClientRect().top >= first.getBoundingClientRect().bottom - 1));
        });
        for (const item of new Set([node, node.firstElementChild, node.lastElementChild])) if (item) observer.observe(item);
        return () => observer.disconnect();
    }, [active]);
    return { ref, wrapped: active && wrapped };
}

export function useHomeSearch() {
    const navigate = usePageNavigate(), { options, status, load } = useSearch();
    const [search, setSearch] = useState(""), [open, setOpen] = useState(false);
    const location = useLocationSearch(load, () => setOpen(true));
    const show = () => { setOpen(true); void load(); };
    const close = () => setOpen(false);
    const select = (option: { to: string } | null) => { if (option) navigate(option.to); };
    return { ...location, options, status, search, setSearch, open, show, close, select };
}
