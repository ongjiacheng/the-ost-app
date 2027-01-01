import { useMemo, useState, type ReactNode } from "react";
import { Box, Container, Paper, Stack } from "@mui/material";
import { useVolumeData } from "../../hooks/useVolumeData";
import { buildNodeVolume } from "../../lib/volume/node";
import Toggle from "../Toggle";
import VolumeGrid from "../volume/VolumeGrid";
import NodeConnections, { type ConnectionProps } from "./NodeConnections";
import type { Flow, Mode, NodeRef } from "../../lib/transport";
import type { NodeVolume } from "../../lib/volume/types";

type Props = {
    mode: Mode;
    node: NodeRef;
    header: ReactNode;
    timings: ReactNode;
    map: (props: { volume: NodeVolume | null; focus: string | null; onFlow: (flow: Flow) => void; onClose: () => void }) => ReactNode;
    tabs: (ConnectionProps & { label: string })[];
};

export default function NodePage({ mode, node, header, map, timings, tabs }: Props) {
    const [tab, setTab] = useState(0), [focus, setFocus] = useState<string | null>(null);
    const active = tab === tabs.length;
    const state = useVolumeData(active, { mode, node: node.codes?.split(" ") ?? [node.code] });
    const { data, entry, filter, flow } = state;
    const volume = useMemo(() => active && data ? buildNodeVolume(mode, node, data, entry?.nodes, filter, flow) : null,
        [active, mode, node, data, entry, filter, flow]);
    const select = (index: number) => { setTab(index); setFocus(null); };
    const change = (next: Flow) => { state.setFlow(next); setFocus(null); };
    return (
        <Container sx={{ pb: 2 }}>
            {header}
            <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1 }}>
                <Stack sx={{ flex: { md: 1 }, minWidth: 0, gap: 1 }}>
                    {map({ volume, focus, onFlow: change, onClose: () => select(0) })}
                    <Box sx={{ display: active ? { xs: "none", md: "block" } : undefined }}>{timings}</Box>
                </Stack>
                <Paper sx={{
                    flex: { md: 1 }, minWidth: 0, contain: { md: "size" }, maxHeight: { xs: "75dvh", md: "none" },
                    display: "flex", flexDirection: "column", overflow: "hidden",
                }}>
                    <Stack direction="row" sx={{ justifyContent: "center", my: 1 }}>
                        <Toggle
                            ariaLabel={mode === "bus" ? "Bus stop details" : "Station details"} value={tab} onChange={select}
                            options={[...tabs.map(({ label }, value) => ({ value, label })), { value: tabs.length, label: "Passenger Volume" }]}
                        />
                    </Stack>
                    {active ? <VolumeGrid mode={mode} volume={volume} state={state} focus={focus} onFocus={setFocus} />
                        : <NodeConnections key={tab} {...tabs[tab]} />}
                </Paper>
            </Stack>
        </Container>
    );
}
