import { useState } from "react";
import { getCache, setCache } from "../../lib/beta/cache";
import { parseSearchOption, type SearchEntry, type SearchOption } from "../../lib/beta/search";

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
