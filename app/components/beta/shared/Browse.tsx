import { useId, type ReactNode } from "react";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import { Box, Card, CardActionArea, FormControl, InputLabel, MenuItem, Select, Tab, Tabs, TextField, Typography } from "@mui/material";
import { formatBrowseOption } from "../../../lib/beta/browse";
import { PageLink as RouterLink } from "./PageLink";

type CategoriesProps = {
    label: string; value: string; options: { value: string; label: string; count?: number }[];
    search: string; placeholder: string; disabled?: boolean; onSearch: (value: string) => void;
    onChange: (value: string) => void; children: ReactNode;
};

export function BrowseCategories({ label, value, options, search, placeholder, disabled, onSearch, onChange, children }: CategoriesProps) {
    const id = useId();
    return (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "220px minmax(0,1fr)" }, gap: 2 }}>
            <Box component="nav" aria-label={label} sx={{ minWidth: 0 }}>
                <FormControl size="small" fullWidth disabled={disabled} sx={{ display: { md: "none" } }}>
                    <InputLabel id={`${id}-label`} shrink>{label}</InputLabel>
                    <Select labelId={`${id}-label`} value={value} label={label} displayEmpty onChange={event => onChange(event.target.value)}>
                        {options.map(item => <MenuItem key={item.value} value={item.value}>{formatBrowseOption(item)}</MenuItem>)}
                    </Select>
                </FormControl>
                <Tabs
                    orientation="vertical" value={value} onChange={(_, next: string) => onChange(next)} aria-label={label}
                    sx={{ display: { xs: "none", md: "flex" }, borderRight: 1, borderColor: "divider" }}
                >
                    {options.map((item, index) => <Tab
                        key={item.value} value={item.value} disabled={disabled} id={`${id}-${index}`} aria-controls={`${id}-results`}
                        label={formatBrowseOption(item)}
                        sx={{ alignItems: "flex-start", textAlign: "left", textTransform: "none", minHeight: 44, py: 1 }}
                    />)}
                </Tabs>
            </Box>
            <Box sx={{ minWidth: 0 }}>
                <TextField
                    label={placeholder} size="small" type="search" value={search} fullWidth
                    onChange={event => onSearch(event.target.value)} sx={{ mb: 2 }}
                />
                <Box id={`${id}-results`} role="tabpanel" aria-label={label} sx={{ minWidth: 0 }}>{children}</Box>
            </Box>
        </Box>
    );
}

type GridProps = { label: string; children: ReactNode; width?: number; empty?: boolean; message?: string };

export function BrowseGrid({ label, children, width = 260, empty, message = "No results available." }: GridProps) {
    if (empty) return <Typography role="status">{message}</Typography>;
    return <Box component="ul" aria-label={label} sx={{
        display: "grid", gridTemplateColumns: `repeat(auto-fill,minmax(min(100%,${width}px),1fr))`, gap: 2, p: 0, m: 0,
    }}>{children}</Box>;
}

type CardProps = {
    title: ReactNode; badge?: ReactNode; heading?: "h3" | "h4";
} & ({ to: string; href?: never } | { href: string; to?: never });

export function BrowseCard({ title, to, href, badge, heading = "h3" }: CardProps) {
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
