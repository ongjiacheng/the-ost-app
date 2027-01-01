import { useEffect } from "react";
import { setCache } from "../lib/cache";

export function useLoaderCache(key: string, data: unknown, ttl = Infinity) {
    useEffect(() => { setCache(key, data, ttl, ttl !== Infinity); }, [key, data, ttl]);
}
