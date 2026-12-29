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
    const { scale, selectedNode: node, flow, mode } = volume;
    const tiers = [
        { color: "info.main", label: `1–${2 * scale}` },
        { color: "success.main", label: `${2 * scale + 1}–${10 * scale}` },
        { color: "warning.main", label: `${10 * scale + 1}–${50 * scale}` },
        { color: "error.main", label: `>${50 * scale}` },
    ];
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
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap", rowGap: 0.25 }}>
                    {tiers.map(({ color, label }) => (
                        <Stack key={label} direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                            <Box sx={{ width: 8, height: 8, borderRadius: "50%", bgcolor: color }} />
                            <Typography variant="caption" sx={{ fontSize: "0.7rem", lineHeight: 1.2 }}>{label}</Typography>
                        </Stack>
                    ))}
                </Stack>
            </Paper>
        </>
    );
}
