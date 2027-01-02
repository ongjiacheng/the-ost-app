import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import { serviceHref } from "../../../lib/transport";
import { BusCaplet } from "../shared/Caplet";
import { PageLink as RouterLink } from "../shared/PageLink";

type Props = { services: string[][]; href?: (code: string) => string; sx?: SxProps<Theme> };

export default function BusServices({ services, href = code => serviceHref({ mode: "bus", code }), sx }: Props) {
    return (
        <Box sx={[{ display: "flex", flexWrap: "wrap", gap: 0.5 }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            {services.map(group => (
                <BusCaplet
                    key={group[0]} code={group[0]} fit={group.length > 1}
                    label={<>{group.map((code, i) => (
                        <Box
                            key={code} component={RouterLink} to={href(code)}
                            sx={{ color: "inherit", textDecoration: "none", "&:hover": { textDecoration: "underline" } }}
                        >
                            {i ? code.replace(/^\d+/, "/") : code}
                        </Box>
                    ))}</>}
                />
            ))}
        </Box>
    );
}
