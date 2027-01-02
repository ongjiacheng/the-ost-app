import type { ReactNode } from "react";
import { Box, Paper, Typography } from "@mui/material";

type Props = {
    ref: React.RefObject<HTMLDivElement | null>;
    label?: string;
    unavailable?: boolean;
    variant?: "overview" | "fill";
    children?: ReactNode;
};

export default function MapView({ ref, label = "Map", unavailable, variant, children }: Props) {
    const overview = variant === "overview", fill = variant === "fill";
    return (
        <Paper
            role="region" aria-label={label}
            sx={{
                position: "relative", overflow: "hidden", minWidth: 0, width: "100%",
                aspectRatio: overview ? "auto" : fill ? { xs: "16 / 9", md: "auto" } : "16 / 9",
                minHeight: overview ? 0 : fill ? { xs: "20rem", md: "14rem" } : "20rem",
                flex: fill ? { md: 1 } : undefined,
                height: overview ? { xs: "18rem", md: "24rem" } : undefined,
                "& .maplibregl-user-location-dot::before": { content: "none" },
                "& .maplibregl-popup-content": { padding: "0.25rem" },
                "& .maplibregl-popup-content:has(.maplibregl-popup-close-button)": { paddingRight: "1.25rem" },
                "& .maplibregl-popup-close-button": { padding: "0 0.25rem", typography: "body2", lineHeight: "1rem", color: "text.secondary" },
            }}
        >
            {unavailable ? <Typography sx={{ p: 2 }}>Map unavailable</Typography> : <>
                <Box ref={ref} sx={{ position: "absolute", inset: 0 }} />
                {children}
            </>}
        </Paper>
    );
}
