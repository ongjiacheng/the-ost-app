import type { ReactNode } from "react";
import { Box, Paper } from "@mui/material";
import { useRefreshHighlight } from "../../../hooks/beta/useNode";
import Tabs from "../../Tabs";
import { SectionHeader } from "../shared/Section";

type Props = {
    label: "Bus" | "Train"; weekly: boolean; onChange: (next: boolean) => void; refresh?: unknown; children: ReactNode;
};

export default function NodeTimings({ label, weekly, onChange, refresh, children }: Props) {
    const ref = useRefreshHighlight(refresh), title = `${label} schedules`;
    return (
        <Paper
            ref={ref} component="section" aria-label={title}
            sx={{
                border: 1, borderColor: "transparent", maxHeight: { xs: "22em", md: "none" }, flex: { md: 1 }, minHeight: 0,
                display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5,
            }}
        >
            <SectionHeader
                title={label === "Bus" ? "Arrivals" : "Train Timings"} variant="h6" sx={{ px: 1, my: 1.5, mb: 1.5 }}
                action={<Tabs
                    ariaLabel={title} value={weekly} onChange={onChange}
                    options={[{ value: false, label: label === "Bus" ? "Live" : "Upcoming" }, { value: true, label: "First / Last" }]}
                />}
            />
            <Box key={String(weekly)} tabIndex={0} sx={{
                px: 1, overflow: "auto", outline: "2px solid transparent", outlineOffset: -2, "&:focus-visible": { outlineColor: "primary.main" },
            }}>
                {children}
            </Box>
        </Paper>
    );
}
