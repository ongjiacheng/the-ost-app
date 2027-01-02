import { useEffect, useRef, type ReactNode } from "react";
import { Box, Paper } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import Tabs from "./Tabs";
import { SectionHeader } from "./Section";

type Props = {
    label: "Bus" | "Train"; weekly: boolean; onChange: (next: boolean) => void; refresh?: unknown; children: ReactNode;
};

export default function NodeTimings({ label, weekly, onChange, refresh, children }: Props) {
    const ref = useRef<HTMLDivElement>(null), { palette } = useTheme(), title = `${label} schedules`;
    useEffect(() => {
        if (!refresh || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        const animation = ref.current?.animate([{ borderColor: palette.secondary.light, offset: 0 }], 1000);
        return () => animation?.cancel();
    }, [refresh, palette.secondary.light]);
    return (
        <Paper
            ref={ref} component="section" aria-label={title}
            sx={{
                border: 1, borderColor: "transparent", maxHeight: { xs: "20rem", md: "none" }, flex: 1, minHeight: 0,
                display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5,
            }}
        >
            <SectionHeader
                title={label === "Bus" ? "Bus Arrivals" : "Train Timings"} variant="h6" sx={{ px: 1, my: 1.5 }}
                action={<Tabs
                    ariaLabel={title} value={weekly} onChange={onChange}
                    options={[{ value: false, label: "Now" }, { value: true, label: "First / Last" }]}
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
