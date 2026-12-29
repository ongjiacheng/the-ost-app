import { compareNumeric } from "../lib/format";
import { fetchDatamall } from "../server/datamall";

import type { BusArrivalType } from "../types";
import type { Route } from "./+types/api.bus-arrival";

async function fetchBusArrivals(code: string, service?: string | null): Promise<BusArrivalType> {
    const params = new URLSearchParams({ BusStopCode: code });
    if (service) params.set("ServiceNo", service);
    const response = await fetchDatamall(`https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival?${params}`);
    if (!response.ok) throw new Response("Failed to fetch bus arrivals", { status: 502 });
    const arrival: BusArrivalType = await response.json();
    arrival.Services.sort((a, b) => compareNumeric(a.ServiceNo, b.ServiceNo));
    return arrival;
}

export async function loader({ request }: Route.LoaderArgs) {
    const params = new URL(request.url).searchParams;
    const code = params.get("BusStopCode");
    if (!code) throw new Response("Missing bus stop code", { status: 400 });
    return fetchBusArrivals(code, params.get("ServiceNo"));
}
