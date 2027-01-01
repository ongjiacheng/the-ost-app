import { useEffect, useRef, type ReactNode } from "react";
import { Box, Paper, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import Toggle from "../Toggle";

type Props = {
    label: "Bus" | "Train"; weekly: boolean; onChange: (next: boolean) => void; refresh?: unknown; children: ReactNode;
};

export default function NodeTimings({ label, weekly, onChange, refresh, children }: Props) {
    const ref = useRef<HTMLDivElement>(null), { palette } = useTheme(), title = `${label} schedules`;
    useEffect(() => {
        if (!refresh || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
        ref.current?.animate([{ borderColor: palette.secondary.light, offset: 0 }], 1000);
    }, [refresh, palette.secondary.light]);
    return (
        <Paper
            ref={ref} component="section" aria-label={title}
            sx={{ border: 1, borderColor: "transparent", maxHeight: "22em", display: "flex", flexDirection: "column", overflow: "hidden", pb: 0.5 }}
        >
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center", my: 1 }}>
                <Toggle
                    ariaLabel={title} value={weekly} onChange={onChange}
                    options={[{ value: false, label: "Next" }, { value: true, label: "First / Last" }]}
                />
                <Typography>{label}</Typography>
            </Stack>
            <Box key={String(weekly)} tabIndex={0} sx={{
                px: 1, overflow: "auto", outline: "2px solid transparent", outlineOffset: -2, "&:focus-visible": { outlineColor: "primary.main" },
            }}>
                {children}
            </Box>
        </Paper>
    );
}
