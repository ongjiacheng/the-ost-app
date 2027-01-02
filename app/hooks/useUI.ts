import { useEffect, useRef, useState } from "react";
import type { PlaybackStatus } from "../lib/video";
import { useColorScheme } from "@mui/material/styles";
import { useLocation, useNavigation } from "react-router";
import { buildPage } from "../lib/analytics";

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

export function useClock(now?: number, enabled = true) {
    const [time, setTime] = useState(() => now ?? Date.now());
    useEffect(() => {
        if (!enabled) return;
        const timer = setInterval(() => setTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [enabled]);
    return time;
}

export function useColorMode(): "light" | "dark" | undefined {
    const { mode, systemMode } = useColorScheme();
    return mode === "system" ? systemMode : mode;
}

export function usePageViews() {
    const location = useLocation(), navigation = useNavigation(), previous = useRef<string | null>(null);
    useEffect(() => {
        if (navigation.state !== "idle" || previous.current === location.pathname) return;
        previous.current = location.pathname;
        const path = buildPage(location.pathname);
        if (!import.meta.env.PROD || !path) return;
        void fetch("/api/page-view", {
            method: "POST", headers: { "Content-Type": "application/json" }, keepalive: true,
            body: JSON.stringify({ path, id: crypto.randomUUID() }),
        }).catch(() => {});
    }, [location.pathname, navigation.state]);
}
