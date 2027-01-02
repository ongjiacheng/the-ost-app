import type { ReactNode } from "react";
import { Box, Container, Grid, Paper, Stack } from "@mui/material";
import { useNodeDetails } from "../../../hooks/beta/useNode";
import Tabs from "../../Tabs";
import VolumeGrid from "../volume/VolumeGrid";
import NodeConnections, { type ConnectionProps } from "./NodeConnections";
import type { Flow, Mode, NodeRef } from "../../../lib/transport";
import type { NodeVolume } from "../../../lib/volume/types";

type Props = {
    mode: Mode;
    node: NodeRef;
    header: ReactNode;
    timings: ReactNode;
    map: (props: { volume: NodeVolume | null; focus: string | null; onFlow: (flow: Flow) => void; onClose: () => void }) => ReactNode;
    tabs: (ConnectionProps & { label: string })[];
};

export default function NodePage({ mode, node, header, map, timings, tabs }: Props) {
    const { tab, active, focus, setFocus, state, volume, select, change, toggle } = useNodeDetails(mode, node);
    return (
        <Container sx={{ pb: 2, display: { md: "flex" }, flexDirection: { md: "column" }, flex: { md: 1 }, minHeight: 0 }}>
            {header}
            <Grid container spacing={2} sx={{ flex: { md: 1 } }}>
                <Grid size={{ xs: 12, md: 6 }} sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
                    {map({ volume, focus, onFlow: change, onClose: () => toggle(false) })}
                    <Box sx={{ display: active ? { xs: "none", md: "flex" } : "flex", flex: { md: 1 }, minHeight: { md: "14rem" } }}>
                        {timings}
                    </Box>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }} sx={{ display: "flex", minHeight: 0 }}>
                    <Paper sx={{
                        flex: 1, minWidth: 0, minHeight: 0, maxHeight: { xs: "75dvh", md: "none" },
                        display: "flex", flexDirection: "column", overflow: "hidden",
                    }}>
                        <Stack direction="row" sx={{ justifyContent: "center", p: 1.5 }}>
                            <Tabs
                                ariaLabel={mode === "bus" ? "Bus stop details" : "Station details"} value={active} onChange={toggle}
                                options={[{ value: false, label: "Destinations" }, { value: true, label: "Passenger Volume" }]}
                            />
                        </Stack>
                        {!active && <Stack direction="row" sx={{ justifyContent: "center", px: 1, pb: 1.5 }}>
                            <Tabs
                                ariaLabel="Destination type" value={tab} onChange={select}
                                options={tabs.map(({ label }, value) => ({ value, label }))}
                            />
                        </Stack>}
                        {active ? <VolumeGrid mode={mode} volume={volume} state={state} focus={focus} onFocus={setFocus} />
                            : <NodeConnections key={tab} {...tabs[tab]} />}
                    </Paper>
                </Grid>
            </Grid>
        </Container>
    );
}
