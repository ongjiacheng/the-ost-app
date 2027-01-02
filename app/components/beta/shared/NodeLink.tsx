import { Box, Link } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { nodeHref, type NodeKind } from "../../../lib/transport";
import { StationCaplet, StopCaplet } from "./Caplet";
import { PageLink as RouterLink } from "./PageLink";

type Props = {
    code: string;
    name: string;
    kind?: NodeKind;
    label?: React.ReactNode;
    truncate?: boolean;
    onClick?: React.MouseEventHandler<HTMLAnchorElement>;
    sx?: SxProps<Theme>;
};

export default function NodeLink({ code, name, kind = "station", label, truncate, onClick, sx }: Props) {
    const text = label ?? name;
    return (
        <Link
            component={RouterLink} to={nodeHref(kind, kind === "stop" ? code : name)} onClick={onClick}
            sx={[
                {
                    display: "inline-flex", flexWrap: truncate ? "nowrap" : "wrap", alignItems: "center",
                    columnGap: 1, rowGap: 0.5,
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
