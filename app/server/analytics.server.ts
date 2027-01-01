import { isbot } from "isbot";
import { buildPage } from "../lib/analytics";

export async function loadPageView(request: Request) {
    if (request.method !== "POST") return new Response(null, { status: 405, headers: { Allow: "POST" } });
    const origin = request.headers.get("origin");
    if (!origin || !URL.canParse(origin)) return new Response(null, { status: 403 });
    const url = new URL(origin);
    if (!/^https?:$/.test(url.protocol) || url.host !== new URL(request.url).host) return new Response(null, { status: 403 });
    if (!request.headers.get("content-type")?.startsWith("application/json")) return new Response(null, { status: 415 });
    if (Number(request.headers.get("content-length")) > 2048) return new Response(null, { status: 413 });
    const reader = request.body?.getReader();
    if (!reader) return new Response(null, { status: 400 });
    let text = "", size = 0;
    const decoder = new TextDecoder();
    try {
        while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            size += value.byteLength;
            if (size > 2048) { await reader.cancel(); return new Response(null, { status: 413 }); }
            text += decoder.decode(value, { stream: true });
        }
        const data: unknown = JSON.parse(text + decoder.decode());
        if (!data || typeof data !== "object" || !("path" in data) || !("id" in data)) return new Response(null, { status: 400 });
        if (typeof data.path !== "string" || typeof data.id !== "string") return new Response(null, { status: 400 });
        const path = buildPage(data.path);
        if (!path || !/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(data.id)) {
            return new Response(null, { status: 400 });
        }
        if (process.env.NODE_ENV === "production" && !isbot(request.headers.get("user-agent") || "")) {
            console.log(JSON.stringify({
                severity: "INFO", event: "page_view", path, id: data.id,
                date: new Date(Date.now() + 28_800_000).toISOString().slice(0, 10),
            }));
        }
        return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    } catch { return new Response(null, { status: 400 }); }
    finally { reader.releaseLock(); }
}
