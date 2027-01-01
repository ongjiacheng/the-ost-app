import { useState } from "react";
import { usePolling } from "./usePolling";
import type { BusArrival } from "../lib/bus/types";

export async function loadArrivals(code: string, signal: AbortSignal, service?: string): Promise<BusArrival> {
    const params = new URLSearchParams({ BusStopCode: code });
    if (service) params.set("ServiceNo", service);
    const response = await fetch(`/api/bus-arrival?${params}`, { signal });
    if (!response.ok) throw new Error(`Bus arrival request failed: ${response.status}`);
    return response.json();
}

export function useBusArrivals(code: string, service?: string, enabled = true) {
    const key = `${code}:${service ?? ""}`;
    const [state, setState] = useState<{ key: string; data: BusArrival | null }>();
    usePolling(enabled && key, 20_000, async signal => {
        try {
            const data = await loadArrivals(code, signal, service);
            if (!signal.aborted) setState({ key, data });
        } catch (error) {
            if (!signal.aborted) setState(prev => service && prev?.key === key ? prev : { key, data: null });
            throw error;
        }
    });
    return state?.key === key ? state.data : undefined;
}
