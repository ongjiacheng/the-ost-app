import { useEffect, useRef, useState, type ReactNode } from "react";
import { Box, Stack, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";

type HeaderProps = { title?: ReactNode; action?: ReactNode; level?: "h2" | "h3"; variant?: "h5" | "h6"; sx?: SxProps<Theme> };

export function SectionHeader({ title, action, level = "h2", variant = level === "h2" ? "h5" : "h6", sx }: HeaderProps) {
    const active = Boolean(title && action), ref = useRef<HTMLDivElement>(null), [state, setState] = useState(false);
    useEffect(() => {
        const node = ref.current;
        if (!active || !node) return;
        const observer = new ResizeObserver(() => {
            const first = node.firstElementChild, last = node.lastElementChild;
            setState(Boolean(first && last && first !== last && last.getBoundingClientRect().top >= first.getBoundingClientRect().bottom - 1));
        });
        for (const item of new Set([node, node.firstElementChild, node.lastElementChild])) if (item) observer.observe(item);
        return () => observer.disconnect();
    }, [active]);
    const wrapped = active && state;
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
                minWidth: 0, overflowWrap: "anywhere", textAlign: wrapped ? "center" : "left",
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

type Props = { title?: ReactNode; action?: ReactNode; level?: "h2" | "h3"; sx?: SxProps<Theme>; children: ReactNode };

export default function Section({ title, action, level = "h2", sx, children }: Props) {
    return (
        <Box component="section" sx={[{ minWidth: 0, textAlign: "left" }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            <SectionHeader title={title} action={action} level={level} />
            {children}
        </Box>
    );
}
