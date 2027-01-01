import { useEffect, useState } from "react";

export function useClock(now?: number, enabled = true) {
    const [time, setTime] = useState(() => now ?? Date.now());
    useEffect(() => {
        if (!enabled) return;
        const timer = setInterval(() => setTime(Date.now()), 1000);
        return () => clearInterval(timer);
    }, [enabled]);
    return time;
}
