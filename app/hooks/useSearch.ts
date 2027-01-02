import { useNavigate } from "react-router";
import { useState } from "react";
import { getCache, setCache } from "../lib/cache";
import { parseSearchOption, type SearchEntry, type SearchOption, type Coordinates } from "../lib/search";

export function useSearch() {
    const saved = getCache<SearchOption[]>("index");
    const [options, setOptions] = useState<SearchOption[]>(() => saved ?? []);
    const [status, setStatus] = useState(() => saved ? "ready" : "idle");
    const load = async () => {
        if (status === "loading" || status === "ready") return;
        setStatus("loading");
        try {
            const response = await fetch("/index.json");
            if (!response.ok) throw new Error("Search unavailable");
            setOptions(setCache("index", ((await response.json()) as SearchEntry[]).map(parseSearchOption)));
            setStatus("ready");
        } catch {
            setStatus("error");
        }
    };

    return { options, status, load };
}

export function useHomeSearch() {
    const navigate = useNavigate(), { options, status, load } = useSearch();
    const [search, setSearch] = useState(""), [open, setOpen] = useState(false);
    const location = useLocationSearch(load, () => setOpen(true));
    const show = () => { setOpen(true); void load(); };
    const close = () => setOpen(false);
    const select = (option: { to: string } | null) => { if (option) navigate(option.to); };
    return { ...location, options, status, search, setSearch, open, show, close, select };
}

function useLocationSearch(load: () => void, open: () => void) {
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
