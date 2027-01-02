import { useId, type ReactNode } from "react";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import { Box, Card, CardActionArea, FormControl, Grid, InputLabel, MenuItem, Select, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { Link as RouterLink } from "react-router";

type CategoriesProps = {
    label: string; value: string; options: { value: string; label: ReactNode }[]; onChange: (value: string) => void;
    search: string; placeholder: string; onSearch: (value: string) => void; disabled?: boolean; children: ReactNode;
};

export function BrowseCategories({ label, value, options, onChange, search, placeholder, onSearch, disabled, children }: CategoriesProps) {
    const id = useId();
    return (
        <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
            <Box component="nav" aria-label={label} sx={{ width: { md: "14rem" }, flexShrink: 0 }}>
                <FormControl fullWidth disabled={disabled} sx={{ display: { md: "none" } }}>
                    <InputLabel id={`${id}-label`} shrink>{label}</InputLabel>
                    <Select labelId={`${id}-label`} value={value} label={label} displayEmpty onChange={event => onChange(event.target.value)}>
                        {options.map(item => <MenuItem key={item.value} value={item.value}>{item.label}</MenuItem>)}
                    </Select>
                </FormControl>
                <Tabs
                    orientation="vertical" value={value} onChange={(_, next: string) => onChange(next)} aria-label={label}
                    sx={{ display: { xs: "none", md: "flex" }, borderRight: 1, borderColor: "divider" }}
                >
                    {options.map((item, index) => <Tab
                        key={item.value} value={item.value} disabled={disabled} id={`${id}-${index}`} aria-controls={`${id}-results`}
                        label={item.label}
                        sx={{ alignItems: "flex-start", textAlign: "left", minHeight: "3rem", py: 1 }}
                    />)}
                </Tabs>
            </Box>
            <Box sx={{ flex: 1, minWidth: 0 }}>
                <TextField
                    label={placeholder} size="small" type="search" value={search} fullWidth
                    onChange={event => onSearch(event.target.value)} sx={{ mb: 2 }}
                />
                <Box id={`${id}-results`} role="tabpanel" aria-label={label}>{children}</Box>
            </Box>
        </Stack>
    );
}

export function BrowseGrid({ label, children }: { label: string; children: ReactNode }) {
    return <Grid container component="ul" aria-label={label} spacing={2} sx={{ p: 0, m: 0 }}>{children}</Grid>;
}

type CardProps = {
    title: ReactNode; badge?: ReactNode; heading?: "h3" | "h4";
} & ({ to: string; href?: never } | { href: string; to?: never });

export function BrowseCard({ title, badge, heading = "h3", to, href }: CardProps) {
    const body = (
        <Stack spacing={0.5} sx={{ p: 1.5, minHeight: badge ? "6rem" : "4rem", justifyContent: "center" }}>
            {badge && <Box sx={{
                display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.5, justifyContent: { xs: "center", md: "flex-start" },
            }}>{badge}</Box>}
            <Stack direction="row" useFlexGap spacing={1} sx={{ alignItems: "center" }}>
                <Box sx={{ width: "1.25rem", flexShrink: 0, display: { md: "none" } }} />
                <Typography component={heading} variant="subtitle1" sx={{
                    flex: 1, fontWeight: 500, overflowWrap: "anywhere", textAlign: { xs: "center", md: "left" },
                }}>{title}</Typography>
                {href ? <ArrowOutwardIcon fontSize="small" aria-hidden="true" sx={{ color: "text.secondary" }} />
                    : <ArrowForwardIcon fontSize="small" aria-hidden="true" sx={{ color: "text.secondary" }} />}
            </Stack>
        </Stack>
    );
    return (
        <Grid component="li" size={{ xs: 12, sm: 6, md: 4, lg: 3 }} sx={{ listStyle: "none" }}>
            <Card variant="outlined" sx={{ height: "100%" }}>
                {to ? <CardActionArea component={RouterLink} to={to} sx={{ height: "100%" }}>{body}</CardActionArea>
                    : <CardActionArea component="a" href={href} sx={{ height: "100%" }}>{body}</CardActionArea>}
            </Card>
        </Grid>
    );
}
