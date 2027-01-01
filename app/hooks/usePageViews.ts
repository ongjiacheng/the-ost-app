import { useEffect, useRef } from "react";
import { useLocation, useNavigation } from "react-router";
import { buildPage } from "../lib/analytics";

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
