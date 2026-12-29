import { useEffect, useEffectEvent } from "react";

import type { BusArrivalType } from "../types";

export function useBusArrival(code: string, tick: number, callback: (arrival: Pick<BusArrivalType, "BusStopCode" | "Services">) => void) {
    const notify = useEffectEvent(callback);
    useEffect(() => {
        const controller = new AbortController(), { signal } = controller;
        fetch(`/api/bus-arrival?BusStopCode=${code}`, { signal })
            .then(response => { if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`); return response.json(); })
            .then(arrival => { if (!signal.aborted) notify({ BusStopCode: code, Services: arrival?.Services ?? [] }); })
            .catch(error => {
                if (signal.aborted) return;
                console.error("Failed to fetch bus arrivals", error);
                notify({ BusStopCode: code, Services: [] });
            });
        return () => controller.abort();
    }, [code, tick]);
}
