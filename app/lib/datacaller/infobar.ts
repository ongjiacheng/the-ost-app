import type { BusStop } from "../bus/types";
import type { Channel } from "./sources";

function formatAlternatives(stop: BusStop, service: string, channel: Channel) {
    return stop.AltSvcNo.map((number, i) => ({ number, suffix: stop.AltSvcSuffix[i] }))
        .filter(({ number, suffix }) => channel !== "TMT" || service !== `${number}${suffix}`)
        .map(({ number, suffix }, i, list) => {
            if (!i) return `${number}${suffix}`;
            return number !== list[i - 1].number ? ` ${number}${suffix}` : `/${suffix}`;
        }).join("");
}

function formatConnections(stop: BusStop, channel: Channel) {
    const stations = stop.StnCode.map((code, i) => {
        const name = `${code} ${stop.StnName[i]}`, exit = `Exit ${stop.StnExit[i]}`;
        return channel === "AT" ? `${name} (${exit})` : `${name} ${exit}`;
    });
    if (channel === "AT") return stop.RoadName + (stations.length ? ` ► ${stations.join(", ")}` : "");
    if (channel === "3449") return [stop.RoadName, stop.BusStopCode, ...stations].join(" | ");
    return (channel === "TMT" ? [...stations, stop.RoadName] : [stop.RoadName, ...stations]).join(" | ");
}

export function formatInfobar(stops: BusStop[], service: string, channel: Channel) {
    return stops.map((stop, i) => {
        const { BusStopName: name, BusStopCode: code } = stop;
        const distance = stop.Distance.toFixed(1);
        const title = channel === "AT" ? `: ${distance} km - ${name} (${code})`
            : ` ${distance} km ${channel === "3449" ? name : `${code} ${name}`}`;
        return `#${i + 1}${title}\n${formatConnections(stop, channel)}\n${formatAlternatives(stop, service, channel)}\n\n`;
    }).join("");
}
