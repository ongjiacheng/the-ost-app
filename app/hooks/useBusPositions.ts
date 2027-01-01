import { useState } from "react";
import { buildBusPositions, sampleBusStops } from "../lib/bus/positions";
import { loadArrivals } from "./useBusArrivals";
import { usePolling } from "./usePolling";
import type { BusCall, BusPosition, BusService } from "../lib/bus/types";

export function useBusPositions(calls: BusCall[], service: BusService, enabled: boolean) {
    const [state, setState] = useState<{ calls: BusCall[]; buses: BusPosition[] }>();
    usePolling(enabled && calls.length && calls, 20_000, async signal => {
        const sampled = sampleBusStops(calls, service, Date.now());
        const results = await Promise.allSettled(sampled.map(stop => loadArrivals(stop.code, signal, service.ServiceNo)));
        if (signal.aborted) return;
        const buses = buildBusPositions(sampled, service, results);
        if (buses) setState({ calls, buses });
    });
    return state?.calls === calls ? state.buses : undefined;
}
