import { useEffect, useRef } from "react";
import type { PlaybackStatus } from "../../lib/video";

export function usePlaybackScroll(calls: unknown[], statuses: PlaybackStatus[], target?: number) {
    const container = useRef<HTMLDivElement>(null), playing = statuses.findIndex(status => status === "current" || status === "next");
    const index = playing < 0 ? target : playing;
    useEffect(() => {
        if (!container.current) return;
        const row = container.current.querySelector("tr[data-active]");
        container.current.scrollTop = row
            ? container.current.scrollTop + row.getBoundingClientRect().top - container.current.getBoundingClientRect().top : 0;
    }, [index, calls]);
    return { container, index };
}
