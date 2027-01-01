import { formatInfobar } from "../lib/datacaller/infobar";
import { channels } from "../lib/datacaller/sources";
import { fetchJson } from "./storage.server";
import type { BusRoute, BusStop } from "../lib/bus/types";

export async function loadInfobar(request: Request) {
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const form = await request.formData();
    if (form.get("secret") !== process.env.DATACALLER_SECRET) return "Invalid password.";
    const service = String(form.get("ServiceNo") ?? ""), direction = Number(form.get("Direction"));
    const channel = channels.find(item => item.value === form.get("Channel"));
    if (!service || !channel) return "";
    const data = await fetchJson<BusRoute | BusStop[]>(`bus/${service}.json`, { optional: true });
    if (!data) return "";
    return formatInfobar((Array.isArray(data) ? data : data.stops).filter(stop => stop.Direction === direction), service, channel.value);
}
