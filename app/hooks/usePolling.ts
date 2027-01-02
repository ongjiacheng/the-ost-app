import { useEffect, useEffectEvent, useState } from "react";
import { setCache } from "../lib/cache";

export function usePolling(key: unknown, interval: number, load: (signal: AbortSignal) => Promise<void>, align = false) {
    const poll = useEffectEvent(load);
    useEffect(() => {
        if (!key) return;
        const controller = new AbortController(), { signal } = controller;
        let timer: ReturnType<typeof setTimeout>;
        async function refresh() {
            try { await poll(signal); }
            catch (error) { if (!signal.aborted) console.error(error); }
            if (!signal.aborted) timer = setTimeout(refresh, align ? interval - Date.now() % interval : interval);
        }
        void refresh();
        return () => { controller.abort(); clearTimeout(timer); };
    }, [key, interval, align]);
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

export function useLoaderCache(key: string, data: unknown, ttl = Infinity) {
    useEffect(() => { setCache(key, data, ttl, ttl !== Infinity); }, [key, data, ttl]);
}
