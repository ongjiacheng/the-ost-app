import type { ReactNode } from "react";
import { Box, Paper, Stack, Typography } from "@mui/material";
import { useRefreshHighlight } from "../../../hooks/beta/useRefreshHighlight";
import Tabs from "../../Tabs";

type Props = {
    label: "Bus" | "Train"; weekly: boolean; onChange: (next: boolean) => void; refresh?: unknown; children: ReactNode;
};

export default function NodeTimings({ label, weekly, onChange, refresh, children }: Props) {
    const ref = useRefreshHighlight(refresh), title = `${label} schedules`;
    return (
        <Paper
            ref={ref} component="section" aria-label={title}
            sx={{ border: 1, borderColor: "transparent", maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}
        >
            <Stack direction={{ xs: "column", md: "row" }} spacing={1}
                sx={{ alignItems: "center", justifyContent: "space-between", px: 1, my: 1.5 }}>
                <Typography component="h2" variant="h6">{label === "Bus" ? "Arrivals" : "Train Timings"}</Typography>
                <Tabs
                    ariaLabel={title} value={weekly} onChange={onChange}
                    options={[{ value: false, label: label === "Bus" ? "Live" : "Upcoming" }, { value: true, label: "First / Last" }]}
                />
            </Stack>
            <Box key={String(weekly)} tabIndex={0} sx={{
                px: 1, overflow: "auto", outline: "2px solid transparent", outlineOffset: -2, "&:focus-visible": { outlineColor: "primary.main" },
            }}>
                {children}
            </Box>
        </Paper>
    );
}
