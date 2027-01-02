import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";

export function usePlayback(callback: (time: number, send: (func: string, args?: unknown[]) => void) => void) {
    const iframe = useRef<HTMLIFrameElement>(null), [playing, setPlaying] = useState(false);
    const listener = useEffectEvent(callback);
    const send = useCallback((func: string, args: unknown[] = []) => {
        iframe.current?.contentWindow?.postMessage(JSON.stringify({ event: "command", func, args }), "https://www.youtube.com");
    }, []);

    useEffect(() => {
        const timer = window.setInterval(() => {
            if (!iframe.current?.contentWindow) setPlaying(false);
            else iframe.current.contentWindow.postMessage(JSON.stringify({ event: "listening" }), "https://www.youtube.com");
        }, 1000);
        const message = (event: MessageEvent) => {
            if (
                event.origin !== "https://www.youtube.com" || event.source !== iframe.current?.contentWindow
                || typeof event.data !== "string" || !event.data.trimStart().startsWith("{")
            ) return;
            const { event: type, info }: { event?: string; info?: number | { currentTime?: unknown; playerState?: unknown } } =
                JSON.parse(event.data);
            const data = type === "infoDelivery" && info && typeof info === "object" ? info : undefined;
            const state = type === "onStateChange" ? info : data?.playerState;
            if (typeof state === "number") setPlaying(state === 1 || state === 3);
            if (typeof data?.currentTime === "number" && Number.isFinite(data.currentTime)) listener(data.currentTime, send);
        };
        window.addEventListener("message", message);
        return () => { window.clearInterval(timer); window.removeEventListener("message", message); };
    }, [send]);

    const seek = useCallback((time: number, play = false) => {
        send("seekTo", [time, true]);
        if (play) send("playVideo");
    }, [send]);
    return { iframe, seek, playing };
}
