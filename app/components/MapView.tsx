import Paper from "@mui/material/Paper";

import type { SxProps, Theme } from "@mui/material/styles";

export type MapViewProps = {
    containerRef: React.RefObject<HTMLDivElement | null>;
    ariaLabel?: string;
    sx?: SxProps<Theme>;
};

export default function MapView({ containerRef, ariaLabel = "Map", sx }: MapViewProps) {
    return (
        <Paper
            ref={containerRef}
            role="region"
            aria-label={ariaLabel}
            sx={[
                {
                    "& .maplibregl-user-location-dot::before": { content: "none" },
                    minWidth: 0,
                    width: "100%",
                    aspectRatio: "16 / 9",
                    "& .maplibregl-popup-content": { padding: "5px" },
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        />
    );
}
