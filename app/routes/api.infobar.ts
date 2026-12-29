import { fetchJson } from "../server/storage";

import type { BusRouteType, BusStopType } from "../types";
import type { Route } from "./+types/api.infobar";

type InfobarStop = BusStopType & { AltSvc: string };

const formatters: Record<string, (stop: InfobarStop, index: number) => string> = {
    "3449": (i, j) => {
        const line1 = `#${j + 1} ${i.Distance.toFixed(1)} km ${i.BusStopName}`;
        const line2 = `${i.RoadName} | ${i.BusStopCode}`.concat(
            i.StnCode.map((s, k) => ` | ${s} ${i.StnName[k]} Exit ${i.StnExit[k]}`).join("")
        );
        return `${line1}\n${line2}\n${i.AltSvc}\n\n`;
    },
    AT: (i, j) => {
        const line1 = `#${j + 1}: ${i.Distance.toFixed(1)} km - ${i.BusStopName} (${i.BusStopCode})`;
        const line2 = i.RoadName.concat(
            i.StnCode.length !== 0
                ? " ► ".concat(i.StnCode.map((s, k) => `${s} ${i.StnName[k]} (Exit ${i.StnExit[k]})`).join(", "))
                : ""
        );
        return `${line1}\n${line2}\n${i.AltSvc}\n\n`;
    },
    TE: (i, j) => {
        const line1 = `#${j + 1} ${i.Distance.toFixed(1)} km ${i.BusStopCode} ${i.BusStopName}`;
        const line2 = i.RoadName.concat(
            i.StnCode.map((s, k) => ` | ${s} ${i.StnName[k]} Exit ${i.StnExit[k]}`).join("")
        );
        return `${line1}\n${line2}\n${i.AltSvc}\n\n`;
    },
    TMT: (i, j) => {
        const line1 = `#${j + 1} ${i.Distance.toFixed(1)} km ${i.BusStopCode} ${i.BusStopName}`;
        const line2 = i.StnCode.map((s, k) => `${s} ${i.StnName[k]} Exit ${i.StnExit[k]} | `).join("").concat(i.RoadName);
        return `${line1}\n${line2}\n${i.AltSvc}\n\n`;
    },
};

export async function action({ request }: Route.ActionArgs) {
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const form = await request.formData();
    if (form.get("secret") !== process.env.DATACALLER_SECRET) return "Invalid password.";

    const service = String(form.get("ServiceNo") ?? "");
    const direction = Number(form.get("Direction"));
    const channel = String(form.get("Channel") ?? "");

    if (!service || !channel || !Object.hasOwn(formatters, channel)) return "";

    const data = await fetchJson<BusRouteType | BusStopType[]>(`bus/${service}.json`, { optional: true });
    if (!data) return "";
    const stops = Array.isArray(data) ? data : data.stops;

    const infobars: InfobarStop[] = stops
        .filter(i => i.Direction === direction)
        .map(bar => ({
            ...bar,
            AltSvc: bar.AltSvcNo
                .map((number, index) => ({ number, suffix: bar.AltSvcSuffix[index] }))
                .filter(({ number, suffix }) => channel !== "TMT" || service !== `${number}${suffix}`)
                .map(({ number, suffix }, index, services) =>
                    index === 0
                        ? `${number}${suffix}`
                        : number !== services[index - 1].number
                            ? ` ${number}${suffix}`
                            : `/${suffix}`
                )
                .join(""),
        }));

    return infobars.map(formatters[channel]).join("");
}
