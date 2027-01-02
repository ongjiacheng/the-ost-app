import type { ReactNode } from "react";
import { Box, Typography } from "@mui/material";

type Props = { label: string; children: ReactNode; width?: number; empty?: boolean; message?: string };

export default function BrowseGrid({ label, children, width = 260, empty, message = "No results available." }: Props) {
    if (empty) return <Typography role="status">{message}</Typography>;
    return <Box component="ul" aria-label={label} sx={{
        display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(min(100%,${width}px),1fr))`, gap: 2, p: 0, m: 0,
    }}>{children}</Box>;
}
