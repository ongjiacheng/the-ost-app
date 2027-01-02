import type { ReactNode } from "react";
import { Box, Paper, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import VolumeOverlay from "../volume/VolumeOverlay";
import type { Flow } from "../../../lib/transport";
import type { NodeVolume, VolumeMap } from "../../../lib/volume/types";

type Props = {
    containerRef: React.RefObject<HTMLDivElement | null>;
    ariaLabel?: string;
    unavailable?: boolean;
    overview?: boolean;
    fill?: boolean;
    volume?: VolumeMap | NodeVolume | null;
    onFlow?: (flow: Flow) => void;
    onClear?: () => void;
    lockFlow?: boolean;
    sx?: SxProps<Theme>;
    children?: ReactNode;
};

export default function MapView({
    containerRef, ariaLabel = "Map", unavailable, overview, fill, volume, onFlow, onClear, lockFlow, sx, children,
}: Props) {
    return (
        <Paper
            role="region" aria-label={ariaLabel}
            sx={[
                {
                    position: "relative", overflow: "hidden", minWidth: 0, width: "100%",
                    aspectRatio: overview ? "auto" : fill ? { xs: "16 / 9", md: "auto" } : "16 / 9",
                    minHeight: overview ? 0 : fill ? { xs: 320, md: "14rem" } : 320,
                    flex: fill ? { md: 1 } : undefined,
                    height: overview ? { xs: 280, md: 380 } : undefined,
                    "& .maplibregl-user-location-dot::before": { content: "none" },
                    "& .maplibregl-popup-content": { padding: "5px" },
                    "& .maplibregl-popup-content:has(.maplibregl-popup-close-button)": { paddingRight: "18px" },
                    "& .maplibregl-popup-close-button": { padding: "0 4px", fontSize: "14px", lineHeight: "16px", color: "#555" },
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {unavailable ? <Typography sx={{ p: 2 }}>Map unavailable</Typography> : <>
                <Box ref={containerRef} sx={{ position: "absolute", inset: 0 }} />
                {volume && onFlow && onClear && <VolumeOverlay volume={volume} onFlow={onFlow} onClear={onClear} lockFlow={lockFlow} />}
                {children}
            </>}
        </Paper>
    );
}
