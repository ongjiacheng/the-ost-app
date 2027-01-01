import type { ReactNode } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import type { SxProps, Theme } from "@mui/material/styles";

type Props = {
    containerRef: React.RefObject<HTMLDivElement | null>;
    ariaLabel?: string;
    unavailable?: boolean;
    sx?: SxProps<Theme>;
    children?: ReactNode;
};

export default function MapView({ containerRef, ariaLabel = "Map", unavailable, sx, children }: Props) {
    return (
        <Paper
            role="region"
            aria-label={ariaLabel}
            sx={[
                {
                    position: "relative", overflow: "hidden", minWidth: 0, width: "100%", aspectRatio: "16 / 9", minHeight: 320,
                    "& .maplibregl-user-location-dot::before": { content: "none" },
                    "& .maplibregl-popup-content": { padding: "5px" },
                    "& .maplibregl-popup-content:has(.maplibregl-popup-close-button)": { paddingRight: "18px" },
                    "& .maplibregl-popup-close-button": { padding: "0 4px", fontSize: "14px", lineHeight: "16px", color: "#555" },
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {unavailable
                ? <Typography sx={{ p: 2 }}>Map Unavailable</Typography>
                : <><Box ref={containerRef} sx={{ position: "absolute", inset: 0 }} />{children}</>}
        </Paper>
    );
}
