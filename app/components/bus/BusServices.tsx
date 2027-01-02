import { Box, Link } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { serviceHref } from "../../lib/transport";
import { Link as RouterLink } from "react-router";

type Props = { services: string[][]; href?: (code: string) => string; sx?: SxProps<Theme> };

export default function BusServices({ services, href = code => serviceHref({ mode: "bus", code }), sx }: Props) {
    return (
        <Box sx={[{ display: "flex", flexWrap: "wrap", columnGap: 1.5, rowGap: 0.25 }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            {services.map(group => (
                <Box component="span" key={group[0]} sx={{ whiteSpace: "nowrap" }}>
                    {group.map((code, i) => (
                        <Link key={code} component={RouterLink} to={href(code)}>
                            {i ? code.replace(/^\d+/, "/") : code}
                        </Link>
                    ))}
                </Box>
            ))}
        </Box>
    );
}
