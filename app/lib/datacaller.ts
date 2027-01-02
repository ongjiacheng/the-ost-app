import type { BusStop } from "./bus";

export type UploadConfig = { title: string; prompt: string; accept: string; pattern: RegExp; error: string };
export type UpdateSource = { key: string; name: string; label: string; upload?: UploadConfig };
export type UpdateEvent = { status?: string; done?: boolean; error?: string; download?: string };
export type Updates = Record<string, string>;

export const channels = [
    { value: "3449", label: "3449 Hyperlapses" }, { value: "AT", label: "Alvetor Transport" },
    { value: "TMT", label: "TheMainTrain" }, { value: "TE", label: "Transit Evolution" },
] as const;

export const sources = [
    { key: "bus", name: "Bus routes", label: "Refresh Bus Routes" },
    { key: "train", name: "Train schedule", label: "Refresh Train Schedule" },
    { key: "index", name: "Stop & station indexes", label: "Refresh Indexes" },
    { key: "map-bus", name: "Bus map", label: "Refresh Bus Map" },
    { key: "map-train", name: "Train map", label: "Refresh Train Map" },
    { key: "pv-bus", name: "Bus passenger volumes", label: "Refresh Bus Volumes" },
    { key: "pv-train", name: "Train passenger volumes", label: "Refresh Train Volumes" },
    {
        key: "upload-pv", name: "Passenger volumes", label: "Upload Volumes",
        upload: {
            title: "Upload passenger volumes",
            prompt: "Choose a CSV file of the format origin_destination_(bus|train)_(YYYYMM).csv.",
            accept: ".csv,text/csv", pattern: /^origin_destination_(bus|train)_\d{6}\.csv$/i,
            error: "Invalid passenger volume upload.",
        },
    },
    { key: "hyperlapse", name: "Bus hyperlapses", label: "Refresh Hyperlapses" },
    {
        key: "upload-timecodes", name: "Stop timecodes", label: "Upload Timecodes",
        upload: {
            title: "Upload stop timecodes",
            prompt: "Choose a JSON file with timecodes of the format (svcNo)_(dir).json.",
            accept: ".json,application/json", pattern: /^\d+[A-Za-z]?_[12]\.json$/,
            error: "Invalid timecode upload.",
        },
    },
    {
        key: "upload-bikethrough", name: "Park Connectors", label: "Upload Bikethrough",
        upload: {
            title: "Upload Park Connectors",
            prompt: "Choose bikethrough.geojson and/or PC JSON files.",
            accept: ".json,.geojson,application/json,application/geo+json",
            pattern: /^(?:bikethrough\.geojson|(?!bikethrough\.json$)[a-z0-9'-]+\.json)$/,
            error: "Invalid bikethrough upload.",
        },
    },
    { key: "playlists", name: "YouTube playlists", label: "Refresh Playlists" },
    { key: "sitemap", name: "Sitemap", label: "Refresh Sitemap" },
] as const satisfies readonly UpdateSource[];

export type Channel = typeof channels[number]["value"];
export type Source = typeof sources[number];
export type UpdateKey = Source["key"];

export function validUpload(config: UploadConfig, files: File[]) {
    return files.length > 0 && files.every(file => config.pattern.test(file.name));
}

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
