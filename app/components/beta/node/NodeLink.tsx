import { Box, Link } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { nodeHref, type NodeKind } from "../../../lib/transport";
import { StationCaplet, StopCaplet } from "../shared/Caplet";
import { PageLink as RouterLink } from "../shared/PageLink";

type Props = {
    kind?: NodeKind;
    code: string;
    name: string;
    label?: React.ReactNode;
    center?: boolean | "mobile";
    truncate?: boolean;
    onClick?: React.MouseEventHandler<HTMLAnchorElement>;
    sx?: SxProps<Theme>;
};

export default function NodeLink({ kind = "station", code, name, label, center, truncate, onClick, sx }: Props) {
    const text = label ?? name;
    return (
        <Link
            component={RouterLink} to={nodeHref(kind, kind === "stop" ? code : name)} onClick={onClick} underline="hover"
            sx={[
                {
                    display: "inline-flex", flexWrap: truncate ? "nowrap" : "wrap", alignItems: "center",
                    justifyContent: center === "mobile" ? { xs: "center", md: "flex-start" } : center ? "center" : undefined,
                    columnGap: "0.5em", rowGap: "0.25em",
                    ...(truncate && { maxWidth: "100%", minWidth: 0 }),
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {kind === "stop" ? <StopCaplet code={code} /> : <StationCaplet code={code} />}
            {truncate
                ? <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{text}</Box>
                : text}
        </Link>
    );
}
