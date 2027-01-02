import { useState } from "react";
import type { Coordinates } from "../../lib/beta/search";

export function useLocationSearch(load: () => void, open: () => void) {
    const [coords, setCoords] = useState<Coordinates | null>(null);
    const [locating, setLocating] = useState(false);
    const [geo, setGeo] = useState("");

    const locate = () => {
        if (coords) { setCoords(null); setGeo(""); return; }
        if (!navigator.geolocation) { setGeo("Location unavailable"); return; }
        setGeo("");
        setLocating(true);
        void load();
        navigator.geolocation.getCurrentPosition(
            ({ coords: { longitude, latitude } }) => { setCoords([longitude, latitude]); setLocating(false); open(); },
            () => { setGeo("Location unavailable"); setLocating(false); },
            { maximumAge: 60_000, timeout: 10_000 }
        );
    };

    return { coords, locating, geo, locate };
}
