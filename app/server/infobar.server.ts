import { channels, type Channel } from "../lib/datacaller";
import { fetchJson } from "./storage.server";
import type { BusRoute, BusStop } from "../lib/bus";

function formatInfobar(stops: BusStop[], service: string, channel: Channel) {
    return stops.map((stop, i) => {
        const { BusStopName: name, BusStopCode: code } = stop, distance = stop.Distance.toFixed(1);
        const title = channel === "AT" ? `: ${distance} km - ${name} (${code})`
            : ` ${distance} km ${channel === "3449" ? name : `${code} ${name}`}`;
        const stations = stop.StnCode.map((id, j) => {
            const label = `${id} ${stop.StnName[j]}`, exit = `Exit ${stop.StnExit[j]}`;
            return channel === "AT" ? `${label} (${exit})` : `${label} ${exit}`;
        });
        const connections = channel === "AT" ? stop.RoadName + (stations.length ? ` ► ${stations.join(", ")}` : "")
            : channel === "3449" ? [stop.RoadName, stop.BusStopCode, ...stations].join(" | ")
                : (channel === "TMT" ? [...stations, stop.RoadName] : [stop.RoadName, ...stations]).join(" | ");
        const alts = stop.AltSvcNo.map((number, j) => ({ number, suffix: stop.AltSvcSuffix[j] }))
            .filter(({ number, suffix }) => channel !== "TMT" || service !== `${number}${suffix}`)
            .map(({ number, suffix }, j, list) => !j || number !== list[j - 1].number ? `${j ? " " : ""}${number}${suffix}` : `/${suffix}`)
            .join("");
        return `#${i + 1}${title}\n${connections}\n${alts}\n\n`;
    }).join("");
}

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
