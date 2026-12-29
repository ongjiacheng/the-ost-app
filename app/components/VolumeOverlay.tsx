import CloseIcon from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import StationCaplet from "./StationCaplet";
import StopCaplet from "./StopCaplet";
import Toggle from "./Toggle";

import type { VolumeMapDataType } from "../lib/volume";

export default function VolumeOverlay({
    volume, onFlow, onClear, lockFlow,
}: {
    volume: VolumeMapDataType;
    onFlow: (flow: "from" | "to") => void;
    onClear: () => void;
    lockFlow?: boolean;
}) {
    const { scale, percent, selectedNode: node, flow, mode } = volume;
    const ticks = percent
        ? ["0%", "33%", "67%", "100%"]
        : ["0", (2 * scale).toLocaleString(), (10 * scale).toLocaleString(), `${(50 * scale).toLocaleString()}+`];
    return (
        <>
            {node && (
                <Paper
                    elevation={3}
                    sx={{
                        position: "absolute", top: 8, left: 8, zIndex: 2, px: 1, py: 0.5, maxWidth: "calc(100% - 60px)",
                        display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap", opacity: 0.94,
                    }}
                >
                    {!lockFlow && (
                        <Toggle
                            ariaLabel="Flow direction" value={flow} onChange={onFlow}
                            options={[{ value: "from", label: "From" }, { value: "to", label: "To" }]}
                            sx={{ "&& .MuiToggleButton-root": { py: 0, px: 0.75, fontSize: "0.7rem" } }}
                        />
                    )}
                    {mode === "bus" ? <StopCaplet code={node.code} /> : <StationCaplet code={node.codes ?? node.code} />}
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>{node.name}</Typography>
                    <IconButton size="small" aria-label="Clear selection" onClick={onClear} sx={{ p: 0.25 }}>
                        <CloseIcon fontSize="small" />
                    </IconButton>
                </Paper>
            )}
            <Paper
                elevation={2}
                sx={{
                    position: "absolute", bottom: 28, left: 8, zIndex: 2, px: 1, py: 0.5, opacity: 0.92,
                    pointerEvents: "none",
                }}
            >
                <Stack spacing={0.25} sx={{ width: 168 }}>
                    <Box sx={theme => ({
                        height: 8, borderRadius: 1,
                        background: `linear-gradient(to right, ${theme.palette.info.main} 0%, ${theme.palette.success.main} 33%, `
                            + `${theme.palette.warning.main} 67%, ${theme.palette.error.main} 100%)`,
                    })} />
                    <Stack direction="row" sx={{ justifyContent: "space-between" }}>
                        {ticks.map(label => (
                            <Typography key={label} variant="caption" sx={{ fontSize: "0.68rem", lineHeight: 1.1 }}>{label}</Typography>
                        ))}
                    </Stack>
                </Stack>
            </Paper>
        </>
    );
}
