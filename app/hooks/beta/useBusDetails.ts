import { useState } from "react";
import { buildCallArrivals } from "../../lib/beta/bus/timings";
import { useBusArrivals } from "../useBusArrivals";
import type { BusCall, BusService } from "../../lib/bus/types";

export type BusDetailsTab = "arrivals" | "services" | "timings";

export function useBusDetails(route: BusCall[], target: BusCall | undefined, service: BusService, enabled: boolean) {
    const [state, setState] = useState<{ direction: number; sequence: number; tab: BusDetailsTab }>();
    const stop = route.find(call => call.Direction === state?.direction && call.StopSequence === state?.sequence) ?? target ?? route[0];
    const tab = state && stop?.Direction === state.direction && stop.StopSequence === state.sequence ? state.tab : "arrivals";
    const arrival = useBusArrivals(stop?.code ?? "", service.ServiceNo, enabled && Boolean(stop) && tab === "arrivals");
    const select = (call: BusCall) => setState({ direction: call.Direction, sequence: call.StopSequence, tab: "arrivals" });
    const change = (next: BusDetailsTab) => {
        if (stop) setState({ direction: stop.Direction, sequence: stop.StopSequence, tab: next });
    };
    return { stop, tab, select, change, arrivals: stop ? buildCallArrivals(stop, service, arrival) : undefined };
}
