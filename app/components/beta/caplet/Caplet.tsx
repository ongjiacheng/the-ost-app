import { PageLink as Link } from "../layout/PageLink";
import Chip from "@mui/material/Chip";


import type { SxProps, Theme } from "@mui/material/styles";

type Props = {
    label: string; large?: boolean; compact?: boolean; to?: string; bgcolor?: string; color?: string; borderRadius?: string | number;
    sx?: SxProps<Theme>;
};

export default function Caplet({ label, large, compact, to, bgcolor, color, borderRadius, sx }: Props) {
    return (
        <Chip
            {...(to ? { clickable: true, component: Link, to } : { component: "span" as const })}
            size={large ? "medium" : "small"}
            label={label}
            sx={[
                theme => ({
                    width: compact ? "1.75em" : "3.75em",
                    height: compact ? "1.75em" : large ? "1.6em" : "1.5em",
                    flexShrink: 0,
                    borderRadius: typeof borderRadius === "number"
                        ? `${borderRadius * Number(theme.shape.borderRadius) / (theme.typography.htmlFontSize * (compact || large ? 1 : 0.9))}em`
                        : borderRadius ?? (large ? "0.5em / 50%" : "0.375em / 50%"),
                    fontSize: large ? "1.25rem" : compact ? "1em" : "0.9em",
                    fontWeight: compact ? 400 : 700,
                    verticalAlign: "middle",
                    "& > .MuiChip-label": { px: compact ? 0 : "0.2em" },
                    bgcolor,
                    color,
                }),
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        />
    );
}
