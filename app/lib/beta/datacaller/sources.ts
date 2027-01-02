import type { UpdateSource, UploadConfig } from "../../datacaller/types";

export const channels = [
    { value: "3449", label: "3449 Hyperlapses" }, { value: "AT", label: "Alvetor Transport" },
    { value: "TMT", label: "TheMainTrain" }, { value: "TE", label: "Transit Evolution" },
] as const;

export const sources = [
    { key: "bus", name: "Bus routes", label: "Refresh bus routes" },
    { key: "train", name: "Train schedule", label: "Refresh train schedule" },
    { key: "index", name: "Stop & station indexes", label: "Refresh indexes" },
    { key: "map-bus", name: "Bus map", label: "Refresh bus map" },
    { key: "map-train", name: "Train map", label: "Refresh train map" },
    { key: "pv-bus", name: "Bus passenger volumes", label: "Refresh bus volumes" },
    { key: "pv-train", name: "Train passenger volumes", label: "Refresh train volumes" },
    {
        key: "upload-pv", name: "Passenger volumes", label: "Upload volumes",
        upload: {
            title: "Upload Passenger Volumes",
            prompt: "Choose a CSV file of the format origin_destination_(bus|train)_(YYYYMM).csv.",
            accept: ".csv,text/csv", pattern: /^origin_destination_(bus|train)_\d{6}\.csv$/i,
            error: "Invalid passenger volume upload.",
        },
    },
    { key: "hyperlapse", name: "Bus hyperlapses", label: "Refresh hyperlapses" },
    {
        key: "upload-timecodes", name: "Stop timecodes", label: "Upload timecodes",
        upload: {
            title: "Upload Stop Timecodes",
            prompt: "Choose a JSON file with timecodes of the format (svcNo)_(dir).json.",
            accept: ".json,application/json", pattern: /^\d+[A-Za-z]?_[12]\.json$/,
            error: "Invalid timecode upload.",
        },
    },
    {
        key: "upload-bikethrough", name: "Park Connectors", label: "Upload bikethrough",
        upload: {
            title: "Upload Park Connectors",
            prompt: "Choose bikethrough.geojson and/or PC JSON files.",
            accept: ".json,.geojson,application/json,application/geo+json",
            pattern: /^(?:bikethrough\.geojson|(?!bikethrough\.json$)[a-z0-9'-]+\.json)$/,
            error: "Invalid bikethrough upload.",
        },
    },
    { key: "playlists", name: "YouTube playlists", label: "Refresh playlists" },
    { key: "sitemap", name: "Sitemap", label: "Refresh sitemap" },
] as const satisfies readonly UpdateSource[];

export type Channel = typeof channels[number]["value"];
export type Source = typeof sources[number];
export type UpdateKey = Source["key"];

export function validUpload(config: UploadConfig, files: File[]) {
    return files.length > 0 && files.every(file => config.pattern.test(file.name));
}
