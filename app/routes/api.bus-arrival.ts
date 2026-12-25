import "dotenv/config";

import type { BusArrivalType } from "../types";
import type { Route } from "./+types/api.bus-arrival";

async function busArrivals(code: string, service?: string | null): Promise<BusArrivalType> {
    const params = new URLSearchParams({ BusStopCode: code });
    if (service) params.set("ServiceNo", service);
    const response = await fetch(`https://datamall2.mytransport.sg/ltaodataservice/v3/BusArrival?${params}`, {
        headers: { AccountKey: process.env.DATAMALL_API_KEY!, accept: "application/json" }
    });
    if (!response.ok) throw new Response("Failed to fetch bus arrivals", { status: 502 });
    const arrival: BusArrivalType = await response.json();
    arrival.Services.sort((a, b) => a.ServiceNo.localeCompare(b.ServiceNo, "en", { numeric: true }));
    return arrival;
}

export async function loader({ request }: Route.LoaderArgs) {
    const { searchParams } = new URL(request.url);
    const code = searchParams.get("BusStopCode");
    if (!code) throw new Response("Missing bus stop code", { status: 400 });
    return busArrivals(code, searchParams.get("ServiceNo"));
}
