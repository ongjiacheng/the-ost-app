import type { ReactNode, RefObject } from "react";
import { Box, Container, Grid, Paper, Stack } from "@mui/material";
import type { useNodeDetails } from "../../hooks/useNode";
import Tabs from "./Tabs";
import VolumeGrid from "../volume/VolumeGrid";
import VolumeOverlay from "../volume/VolumeOverlay";
import MapView from "./MapView";
import NodeConnections from "./NodeConnections";
import type { ConnectionProps } from "./NodeConnections";

type Props = {
    details: ReturnType<typeof useNodeDetails>;
    header: ReactNode;
    map: RefObject<HTMLDivElement | null>;
    label: string;
    timings: ReactNode;
    tabs: (ConnectionProps & { title: string })[];
};

export default function NodePage({ details, header, map, label, timings, tabs }: Props) {
    const { mode, available, tab, active, volume, select, change, toggle } = details;
    return (
        <Container sx={{ pb: 2, display: { md: "flex" }, flexDirection: { md: "column" }, flex: { md: 1 }, minHeight: 0 }}>
            {header}
            <Grid container spacing={2} sx={{ flex: { md: 1 }, minHeight: 0, flexWrap: { md: "nowrap" } }}>
                <Grid size={{ xs: 12, md: 6 }} sx={{ display: "flex", flexDirection: "column", gap: 2, minHeight: 0 }}>
                    <MapView ref={map} label={label} unavailable={!available} variant="fill">
                        {volume && <VolumeOverlay volume={volume} onFlow={change} onClear={() => toggle(false)} />}
                    </MapView>
                    <Box sx={{ display: active ? { xs: "none", md: "flex" } : "flex", flex: { md: 1 }, minHeight: { md: "14rem" } }}>
                        {timings}
                    </Box>
                </Grid>
                <Grid size={{ xs: 12, md: 6 }} sx={{ display: "flex", minHeight: 0 }}>
                    <Paper sx={{
                        flex: 1, minWidth: 0, minHeight: 0, contain: { md: "size" }, maxHeight: { xs: "75dvh", md: "none" },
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
                                options={tabs.map(({ title }, value) => ({ value, label: title }))}
                            />
                        </Stack>}
                        {active ? <VolumeGrid details={details} /> : <NodeConnections key={tab} {...tabs[tab]} />}
                    </Paper>
                </Grid>
            </Grid>
        </Container>
    );
}
