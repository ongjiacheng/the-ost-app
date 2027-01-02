import { useState } from "react";
import { buildBusStatuses } from "../../lib/beta/bus/calls";
import { usePlayback } from "../usePlayback";
import type { BusCall } from "../../lib/bus/types";
import type { Hyperlapse, PlaybackStatus } from "../../lib/video";

export function useBusPlayback(route: BusCall[], direction: number, video?: Hyperlapse) {
    const [state, setState] = useState<{ video: string; direction: number; statuses: PlaybackStatus[] }>();
    const { iframe, seek: play } = usePlayback(time => {
        if (!video) return;
        const statuses = buildBusStatuses(route, time);
        setState(prev => prev?.video === video.videoId && prev.direction === direction && prev.statuses.length === statuses.length
            && prev.statuses.every((status, index) => status === statuses[index]) ? prev : { video: video.videoId, direction, statuses });
    });
    return { iframe, play, statuses: state?.video === video?.videoId && state?.direction === direction ? state.statuses : [] };
}
