import type { FeatureCollection } from "geojson";
import { formatPCDescription } from "../lib/pc/catalog";
import { fetchJson } from "./storage.server";
import type { PC, PCLink } from "../lib/pc/types";

export async function fetchPCNetwork() {
    return (await fetchJson<FeatureCollection>("bikethrough.geojson", { error: "Failed to fetch Park Connector map" }))!;
}

function fetchPC(id: string, optional = false) {
    return fetchJson<PC>(`bikethrough/${encodeURIComponent(id)}.json`, {
        optional, notFound: "Park Connector not found", error: "Failed to fetch Park Connector",
    });
}

async function loadLinks(pc: PC) {
    const ids = new Set([...pc.labels.map(label => label.link?.id), ...pc.direction.map(dir => dir.next?.id)]);
    const links: Record<string, PCLink[]> = Object.create(null);
    await Promise.all([...ids].map(async id => {
        if (!id) return;
        const item = await fetchPC(id, true);
        if (item) links[id] = item.direction.map(dir => ({
            bound: dir.bound, start: dir.start.time, end: dir.end.time, coordinates: dir.tracks.map(point => point.coordinate),
        }));
    }));
    return links;
}

export async function loadPC(id: string) {
    const pc = (await fetchPC(id))!;
    const [linked, network] = await Promise.all([loadLinks(pc), fetchPCNetwork()]);
    return { pc, linked, network, description: formatPCDescription(pc) };
}
