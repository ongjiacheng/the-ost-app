import type { ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";

type Props = {
    title?: ReactNode; action?: ReactNode; children: ReactNode; level?: "h2" | "h3"; sx?: SxProps<Theme>; id?: string;
};

export default function Section({ title, action, children, level = "h2", sx, id }: Props) {
    return (
        <Box component="section" id={id} sx={[{ minWidth: 0, textAlign: "left" }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            {(title || action) && <Stack direction={{ xs: "column", md: "row" }} sx={{
                alignItems: { xs: "center", md: action ? "center" : "flex-start" },
                justifyContent: "space-between", gap: 2, mb: action ? 2 : 1,
            }}>
                {title && <Typography component={level} variant={level === "h2" ? "h5" : "h6"} sx={{
                    py: 0, width: { xs: "100%", md: "auto" }, textAlign: { xs: "center", md: "left" },
                }}>{title}</Typography>}
                {action}
            </Stack>}
            {children}
        </Box>
    );
}
