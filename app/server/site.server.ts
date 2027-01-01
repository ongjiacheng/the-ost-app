import { base } from "./storage.server";

export async function loadSiteFile(request: Request) {
    const path = new URL(request.url).pathname;
    if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    const response = await fetch(`${base}${path}`);
    return new Response(request.method === "HEAD" ? null : response.body, {
        status: response.status,
        headers: { "Content-Type": path === "/index.json" ? "application/json" : "text/plain; charset=utf-8", "Cache-Control": "no-cache" },
    });
}
