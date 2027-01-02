import { PageLink as RouterLink } from "../layout/PageLink";
import type { ReactNode } from "react";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import { Box, Card, CardActionArea, Typography } from "@mui/material";

type Props = {
    title: ReactNode; badge?: ReactNode; heading?: "h3" | "h4";
} & ({ to: string; href?: never } | { href: string; to?: never });

export default function BrowseCard({ title, to, href, badge, heading = "h3" }: Props) {
    const body = (
        <Box sx={{
            p: 1.5, minHeight: badge ? 88 : 64, display: "flex", flexDirection: "column", justifyContent: "center",
            gap: 0.5, height: "100%", boxSizing: "border-box",
        }}>
            {badge && <Box sx={{
                display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.5, justifyContent: { xs: "center", md: "flex-start" },
            }}>{badge}</Box>}
            <Box sx={{
                display: "grid", gridTemplateColumns: { xs: "20px minmax(0,1fr) 20px", md: "minmax(0,1fr) 20px" },
                alignItems: "center", gap: 1,
            }}>
                <Typography component={heading} variant="subtitle1" sx={{
                    fontWeight: 600, overflowWrap: "anywhere", gridColumn: { xs: 2, md: 1 }, textAlign: { xs: "center", md: "left" },
                }}>{title}</Typography>
                {href ? <ArrowOutwardIcon fontSize="small" aria-hidden="true" sx={{ color: "text.secondary" }} />
                    : <ArrowForwardIcon fontSize="small" aria-hidden="true" sx={{ color: "text.secondary" }} />}
            </Box>
        </Box>
    );
    return (
        <Card component="li" variant="outlined" sx={{ height: "100%", listStyle: "none", minWidth: 0 }}>
            {to ? <CardActionArea component={RouterLink} to={to} sx={{ height: "100%" }}>{body}</CardActionArea>
                : <CardActionArea component="a" href={href} sx={{ height: "100%" }}>{body}</CardActionArea>}
        </Card>
    );
}
