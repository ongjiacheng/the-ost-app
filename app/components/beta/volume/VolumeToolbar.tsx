import CloseIcon from "@mui/icons-material/Close";
import { Box, IconButton } from "@mui/material";
import { QuickFilter, QuickFilterClear, QuickFilterControl, type GridSlotProps } from "@mui/x-data-grid";
import type { Flow } from "../../../lib/transport";
import Tabs from "../../Tabs";

declare module "@mui/x-data-grid" {
    interface ToolbarPropsOverrides {
        volume?: { flow: Flow; change: (flow: Flow) => void };
    }
}

export default function VolumeToolbar({ volume }: GridSlotProps["toolbar"]) {
    if (!volume) return null;
    const label = volume.flow === "from" ? "Search destinations" : "Search origins";
    return (
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, p: 1, justifyContent: { xs: "center", md: "flex-start" } }}>
            <Tabs
                ariaLabel="Volume measured from or to this location" value={volume.flow} onChange={volume.change} sx={{ flexShrink: 0 }}
                options={[{ value: "from", label: "From" }, { value: "to", label: "To" }]}
            />
            <QuickFilter expanded style={{ flex: "1 1 140px", minWidth: 0 }}>
                <QuickFilterControl
                    aria-label={label} placeholder={label} size="small" style={{ width: "100%" }}
                    slotProps={{ input: { endAdornment: <QuickFilterClear render={
                        <IconButton size="small" aria-label="Clear search"><CloseIcon fontSize="small" /></IconButton>
                    } /> } }}
                />
            </QuickFilter>
        </Box>
    );
}
