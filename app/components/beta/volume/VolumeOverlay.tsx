import CloseIcon from "@mui/icons-material/Close";
import { Box, IconButton, Paper, Stack, Typography } from "@mui/material";
import Tabs from "../../Tabs";
import { StationCaplet, StopCaplet } from "../shared/Caplet";
import type { Flow } from "../../../lib/transport";
import type { VolumeMap } from "../../../lib/volume/types";
import { getVolumeStops } from "../../../lib/volume/counts";

export default function VolumeOverlay({
    volume, onFlow, onClear,
}: {
    volume: VolumeMap;
    onFlow?: (flow: Flow) => void;
    onClear: () => void;
}) {
    const { percent, selectedNode: node, flow, mode } = volume;
    const tick = { lineHeight: 1.1 };
    const row = (labels: string[]) => (
        <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            {labels.map(label => <Typography key={label} variant="caption" sx={tick}>{label}</Typography>)}
        </Stack>
    );
    const tag = (text: string, dot?: boolean) => (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
            <Box sx={{
                bgcolor: "text.secondary",
                ...(dot ? { width: "0.5rem", height: "0.5rem", borderRadius: "50%", mx: 0.25 }
                    : { width: "0.75rem", height: "0.25rem", borderRadius: 1 }),
            }} />
            <Typography variant="caption" sx={tick}>{text}</Typography>
        </Stack>
    );
    return (
        <>
            {node && (
                <Stack
                    component={Paper} elevation={2} direction="row" useFlexGap spacing={1}
                    sx={{
                        position: "absolute", top: "0.5rem", left: "0.5rem", right: "4rem", width: "fit-content",
                        zIndex: 2, px: 1, py: 0.5, alignItems: "center", flexWrap: "wrap", opacity: 0.9,
                    }}
                >
                    {onFlow && (
                        <Tabs
                            ariaLabel="Flow direction" value={flow} onChange={onFlow} compact
                            options={[{ value: "from", label: "From" }, { value: "to", label: "To" }]}
                        />
                    )}
                    {mode === "bus" ? <StopCaplet code={node.code} /> : <StationCaplet code={node.codes ?? node.code} />}
                    <Typography variant="caption" sx={{ fontWeight: 500 }}>{node.name}</Typography>
                    <IconButton size="small" aria-label="Clear selection" onClick={onClear} sx={{ p: 0.25 }}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Stack>
            )}
            <Paper
                elevation={2}
                sx={{ position: "absolute", bottom: "0.5rem", left: "0.5rem", zIndex: 2, px: 1, py: 0.5, opacity: 0.9, pointerEvents: "none" }}
            >
                <Box sx={{
                    display: "grid", gridTemplateColumns: percent ? "auto 10rem" : "10rem",
                    columnGap: 1, rowGap: 0.5, alignItems: "center",
                }}>
                    {percent && <>{tag("Load")}{row(["0%", "33%", "67%", "100%"])}</>}
                    <Box sx={theme => ({
                        gridColumn: percent ? 2 : 1, height: "0.5rem", borderRadius: 1,
                        background: `linear-gradient(to right, ${theme.palette.info.main} 0%, ${theme.palette.success.main} 33%, `
                            + `${theme.palette.warning.main} 67%, ${theme.palette.error.main} 100%)`,
                    })} />
                    {percent && tag(mode === "bus" ? "Stops" : "Stations", true)}
                    {row(["0", ...getVolumeStops(volume).map((stop, index) => `${stop.toLocaleString()}${index === 2 ? "+" : ""}`)])}
                </Box>
            </Paper>
        </>
    );
}
