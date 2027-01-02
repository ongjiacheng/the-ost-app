import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import BusCaplet from "../caplet/BusCaplet";

type Props = { services: string[]; href: (code: string) => string; sx?: SxProps<Theme> };

export default function BusServices({ services, href, sx }: Props) {
    return <Box sx={[{ display: "flex", flexWrap: "wrap", gap: 0.5 }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
        {services.map(code => <BusCaplet key={code} code={code} to={href(code)} />)}
    </Box>;
}
