import CloseIcon from "@mui/icons-material/Close";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import Toggle from "../Toggle";

import type { VolumeMapDataType } from "../../lib/volume";

export default function VolumeOverlay({
    volume, onFlow, onClear, lockFlow,
}: {
    volume: VolumeMapDataType;
    onFlow: (flow: "from" | "to") => void;
    onClear: () => void;
    lockFlow?: boolean;
}) {
    const { scale, percent, selectedNode: node, flow, mode } = volume;
    const tick = { fontSize: "0.68rem", lineHeight: 1.1 };
    const row = (labels: string[]) => (
        <Stack direction="row" sx={{ justifyContent: "space-between" }}>
            {labels.map(label => <Typography key={label} variant="caption" sx={tick}>{label}</Typography>)}
        </Stack>
    );
    const tag = (text: string, dot?: boolean) => (
        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
            <Box sx={{
                bgcolor: "text.secondary",
                ...(dot ? { width: 8, height: 8, borderRadius: "50%", mx: "2px" } : { width: 12, height: 3, borderRadius: 1 }),
            }} />
            <Typography variant="caption" sx={tick}>{text}</Typography>
        </Stack>
    );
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
            <Paper elevation={2} sx={{ position: "absolute", bottom: 28, left: 8, zIndex: 2, px: 1, py: 0.5, opacity: 0.92, pointerEvents: "none" }}>
                <Box sx={{
                    display: "grid", gridTemplateColumns: percent ? "auto 168px" : "168px",
                    columnGap: 1, rowGap: 0.25, alignItems: "center",
                }}>
                    {percent && <>{tag("Load")}{row(["0%", "33%", "67%", "100%"])}</>}
                    <Box sx={theme => ({
                        gridColumn: percent ? 2 : 1, height: 8, borderRadius: 1,
                        background: `linear-gradient(to right, ${theme.palette.info.main} 0%, ${theme.palette.success.main} 33%, `
                            + `${theme.palette.warning.main} 67%, ${theme.palette.error.main} 100%)`,
                    })} />
                    {percent && tag(mode === "bus" ? "Stops" : "Stations", true)}
                    {row(["0", (2 * scale).toLocaleString(), (10 * scale).toLocaleString(), `${(50 * scale).toLocaleString()}+`])}
                </Box>
            </Paper>
        </>
    );
}
