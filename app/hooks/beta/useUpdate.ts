import { useState } from "react";
import { useRevalidator } from "react-router";
import type { UpdateKey } from "../../lib/beta/datacaller/sources";
import type { UpdateEvent } from "../../lib/datacaller/types";

export function useUpdate(key: UpdateKey, secret: string) {
    const revalidator = useRevalidator();
    const [running, setRunning] = useState(false), [status, setStatus] = useState(""), [failed, setFailed] = useState(false);

    async function run(files: File[] = []) {
        const body = new FormData();
        body.set("secret", secret);
        body.set("update", key);
        for (const file of files) body.append("file", file);
        setRunning(true); setFailed(false); setStatus("Starting...");
        try {
            const response = await fetch("/api/update", { method: "POST", body });
            if (!response.ok || !response.body) { setFailed(true); setStatus(await response.text()); return; }
            const reader = response.body.getReader(), decoder = new TextDecoder();
            let buffer = "";
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const parts = buffer.split("\n\n");
                buffer = parts.pop() ?? "";
                for (const part of parts) {
                    if (!part.startsWith("data: ")) continue;
                    const event: UpdateEvent = JSON.parse(part.slice(6));
                    if (event.download) {
                        const anchor = document.createElement("a");
                        anchor.href = event.download;
                        anchor.target = "_blank";
                        anchor.download = "";
                        anchor.rel = "noopener noreferrer";
                        document.body.append(anchor);
                        anchor.click();
                        anchor.remove();
                    }
                    if (event.error) { setFailed(true); setStatus(event.error); }
                    else if (event.status) setStatus(event.status);
                    if (event.done) revalidator.revalidate();
                }
            }
        } catch (error) { setFailed(true); setStatus(error instanceof Error ? error.message : String(error)); }
        finally { setRunning(false); }
    }
    return { running, status, failed, run };
}
