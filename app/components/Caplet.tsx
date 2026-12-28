import Chip from "@mui/material/Chip";
import { Link } from "react-router";

import type { SxProps, Theme } from "@mui/material/styles";

export type CapletProps = {
    label: string;
    large?: boolean;
    to?: string;
    bgcolor?: string;
    color?: string;
    borderRadius?: string | number;
    sx?: SxProps<Theme>;
};

export default function Caplet({ label, large, to, bgcolor, color, borderRadius, sx }: CapletProps) {
    return (
        <Chip
            {...(to ? { clickable: true, component: Link, to } : { component: "span" as const })}
            size={large ? "medium" : "small"}
            label={label}
            sx={[
                {
                    width: "3.75em",
                    height: large ? "2em" : "1.5em",
                    flexShrink: 0,
                    borderRadius: borderRadius ?? (large ? "0.5em / 50%" : "0.375em / 50%"),
                    fontSize: large ? "1rem" : "0.9em",
                    fontWeight: 700,
                    verticalAlign: "middle",
                    "& > .MuiChip-label": { px: "0.2em" },
                    bgcolor,
                    color,
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        />
    );
}
