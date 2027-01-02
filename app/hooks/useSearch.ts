import { useState } from "react";
import { useNavigate } from "react-router";
import { getCache, setCache } from "../lib/cache";
import type { Coordinates, SearchEntry, SearchOption } from "../lib/transport";

export function useSearch() {
    const navigate = useNavigate(), saved = getCache<SearchOption[]>("index");
    const [options, setOptions] = useState<SearchOption[]>(() => saved ?? []);
    const [status, setStatus] = useState(() => saved ? "ready" : "idle");
    const [search, setSearch] = useState(""), [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<Coordinates | null>(null), [locating, setLocating] = useState(false), [geo, setGeo] = useState("");
    const load = async () => {
        if (status === "loading" || status === "ready") return;
        setStatus("loading");
        try {
            const response = await fetch("/index.json");
            if (!response.ok) throw new Error("Search unavailable");
            setOptions(setCache("index", ((await response.json()) as SearchEntry[]).map(
                ([label, to, target]) => ({ label, to, target, words: label.toLowerCase().split(/\s+/) })
            )));
            setStatus("ready");
        } catch {
            setStatus("error");
        }
    };
    const show = () => { setOpen(true); void load(); };
    const close = () => setOpen(false);
    const select = (option: { to: string } | null) => { if (option) navigate(option.to); };
    const locate = () => {
        if (coords) { setCoords(null); setGeo(""); return; }
        if (!navigator.geolocation) { setGeo("Location unavailable"); return; }
        setGeo(""); setLocating(true); void load();
        navigator.geolocation.getCurrentPosition(
            ({ coords: { longitude, latitude } }) => { setCoords([longitude, latitude]); setLocating(false); setOpen(true); },
            () => { setGeo("Location unavailable"); setLocating(false); },
            { maximumAge: 60_000, timeout: 10_000 }
        );
    };
    return { options, status, search, setSearch, open, show, close, select, coords, locating, geo, locate };
}
