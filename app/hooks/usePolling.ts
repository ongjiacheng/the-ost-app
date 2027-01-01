import { useEffect, useEffectEvent } from "react";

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
