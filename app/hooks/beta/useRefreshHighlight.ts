import { useEffect, useRef } from "react";
import { useTheme } from "@mui/material/styles";

export function useRefreshHighlight(refresh: unknown) {
    const ref = useRef<HTMLDivElement>(null), { palette } = useTheme();
    useEffect(() => {
        if (!refresh || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const animation = ref.current?.animate([{ borderColor: palette.secondary.light, offset: 0 }], 1000);
        return () => animation?.cancel();
    }, [refresh, palette.secondary.light]);
    return ref;
}
