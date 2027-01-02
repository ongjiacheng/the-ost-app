import type { ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { useWrapped } from "../../../hooks/beta/useUI";

type HeaderProps = { title?: ReactNode; action?: ReactNode; level?: "h2" | "h3"; variant?: "h5" | "h6"; sx?: SxProps<Theme> };

export function SectionHeader({ title, action, level = "h2", variant = level === "h2" ? "h5" : "h6", sx }: HeaderProps) {
    const { ref, wrapped } = useWrapped(Boolean(title && action));
    if (!title && !action) return null;
    return (
        <Stack ref={ref} direction="row" sx={[
            {
                flexWrap: "wrap", alignItems: "center",
                justifyContent: wrapped ? "center" : action ? "space-between" : "flex-start",
                columnGap: 2, rowGap: 1, mb: action ? 2 : 1,
            },
            ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
        ]}>
            {title && <Typography component={level} variant={variant} sx={{
                py: 0, minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere", textAlign: wrapped ? "center" : "left",
                "& a": { justifyContent: wrapped ? "center" : "flex-start" },
            }}>{title}</Typography>}
            {action}
        </Stack>
    );
}

export function MediaLayout({ children }: { children: ReactNode }) {
    return (
        <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 2, mt: 2, "& > *": { flex: { md: 1 }, minWidth: 0 } }}>
            {children}
        </Stack>
    );
}

type Props = { title?: ReactNode; action?: ReactNode; children: ReactNode; level?: "h2" | "h3"; sx?: SxProps<Theme>; id?: string };

export default function Section({ title, action, children, level = "h2", sx, id }: Props) {
    return (
        <Box component="section" id={id} sx={[{ minWidth: 0, textAlign: "left" }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            <SectionHeader title={title} action={action} level={level} />
            {children}
        </Box>
    );
}
