import type { FeatureCollection } from "geojson";
import type { PC, PCLink } from "../lib/pc";
import { fetchJson } from "./storage.server";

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
    const first = pc.direction[0];
    const description = `${pc.title} is a park connector`
        + (pc.routes.names.length ? ` along the ${new Intl.ListFormat("en").format(pc.routes.names)}` : "")
        + (first ? ` connecting ${first.start.pc || first.start.road} and ${first.end.pc || first.end.road}` : "") + ".";
    return { pc, linked, network, description };
}
