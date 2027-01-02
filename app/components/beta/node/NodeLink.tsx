import { PageLink as RouterLink } from "../layout/PageLink";
import Link from "@mui/material/Link";
import type { SxProps, Theme } from "@mui/material/styles";
import { nodeHref, type NodeKind } from "../../../lib/transport";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";

type Props = {
    kind?: NodeKind;
    code: string;
    name: string;
    label?: React.ReactNode;
    center?: boolean;
    onClick?: React.MouseEventHandler<HTMLAnchorElement>;
    sx?: SxProps<Theme>;
};

export default function NodeLink({ kind = "station", code, name, label, center, onClick, sx }: Props) {
    return (
        <Link
            component={RouterLink} to={nodeHref(kind, kind === "stop" ? code : name)} onClick={onClick} underline="hover"
            sx={[
                {
                    display: "inline-flex", flexWrap: "wrap", alignItems: "center",
                    justifyContent: center ? "center" : undefined, columnGap: "0.5em", rowGap: "0.25em",
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {kind === "stop" ? <StopCaplet code={code} /> : <StationCaplet code={code} />}{label ?? name}
        </Link>
    );
}
