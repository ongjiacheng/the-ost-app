import { useCallback, useEffect, useEffectEvent, useRef } from "react";

export function useYouTube(onTime: (time: number, send: (func: string, args?: unknown[]) => void) => void) {
    const iframe = useRef<HTMLIFrameElement>(null);
    const listener = useEffectEvent(onTime);

    const send = useCallback((func: string, args: unknown[] = []) => {
        iframe.current?.contentWindow?.postMessage(
            JSON.stringify({ event: "command", func, args }),
            "https://www.youtube.com"
        );
    }, []);

    useEffect(() => {
        const timer = window.setInterval(
            () => iframe.current?.contentWindow?.postMessage(JSON.stringify({ event: "listening" }), "https://www.youtube.com"),
            1000
        );
        const message = (event: MessageEvent) => {
            if (
                event.origin !== "https://www.youtube.com" ||
                event.source !== iframe.current?.contentWindow ||
                typeof event.data !== "string" ||
                !event.data.trimStart().startsWith("{")
            ) return;
            const { event: type, info }: { event?: string; info?: { currentTime?: unknown } } = JSON.parse(event.data);
            const time = info?.currentTime;
            if (type !== "infoDelivery" || typeof time !== "number" || !Number.isFinite(time)) return;
            listener(time, send);
        };
        window.addEventListener("message", message);
        return () => {
            window.clearInterval(timer);
            window.removeEventListener("message", message);
        };
    }, [send]);

    return { iframe, send };
}
