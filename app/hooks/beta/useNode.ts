import { useEffect, useMemo, useRef, useState } from "react";
import { useTheme } from "@mui/material/styles";
import { buildNodeVolume } from "../../lib/volume/node";
import { useVolumeData } from "../useVolumeData";
import type { Flow, Mode, NodeRef } from "../../lib/transport";

export function useNodeDetails(mode: Mode, node: NodeRef) {
    const [tab, setTab] = useState(0), [active, setActive] = useState(false), [focus, setFocus] = useState<string | null>(null);
    const state = useVolumeData(active, { mode, node: node.codes?.split(" ") ?? [node.code] });
    const { data, entry, filter, flow } = state;
    const volume = useMemo(() => active && data ? buildNodeVolume(mode, node, data, entry?.nodes, filter, flow) : null,
        [active, mode, node, data, entry, filter, flow]);
    const select = (index: number) => { setTab(index); setFocus(null); };
    const change = (next: Flow) => { state.setFlow(next); setFocus(null); };
    const toggle = (next: boolean) => { setActive(next); setFocus(null); };
    return { mode, available: Boolean(node.coordinates), tab, active, focus, setFocus, state, volume, select, change, toggle };
}

export function useRefreshHighlight(refresh: unknown) {
    const ref = useRef<HTMLDivElement>(null), { palette } = useTheme();
    useEffect(() => {
        if (!refresh || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const animation = ref.current?.animate([{ borderColor: palette.secondary.light, offset: 0 }], 1000);
        return () => animation?.cancel();
    }, [refresh, palette.secondary.light]);
    return ref;
}
