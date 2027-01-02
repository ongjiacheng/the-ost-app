import { Link as RouterLink } from "react-router";
import { Children } from "react";
import { Box, Breadcrumbs, Link, Stack, Typography } from "@mui/material";

type BreadcrumbItem = { label: string; to?: string; };

type Props = {
    breadcrumbs: BreadcrumbItem[]; badge?: React.ReactNode; title: React.ReactNode;
    description?: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode;
};

export default function Header({ breadcrumbs, badge, title, description, action, children }: Props) {
    const details = Children.toArray(children).length > 0;
    const control = action && <Stack direction="row" sx={{ alignItems: "center", ml: { md: "auto" } }}>{action}</Stack>;
    return (
        <>
            <Breadcrumbs aria-label="Breadcrumb" maxItems={3}>
                {breadcrumbs.map((item, index) => {
                    const last = index === breadcrumbs.length - 1;
                    if (last || !item.to) {
                        return (
                            <Typography key={item.label} color="text.primary" aria-current={last ? "page" : undefined}>{item.label}</Typography>
                        );
                    }
                    return (
                        <Link key={item.label} component={RouterLink} to={item.to}>{item.label}</Link>
                    );
                })}
            </Breadcrumbs>
            <Stack sx={{ textAlign: { xs: "center", md: "left" }, py: 1, gap: 1 }}>
                <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    <Typography
                        component="h1" variant="h3"
                        sx={{
                            display: "flex", flexWrap: "wrap", alignItems: "center",
                            justifyContent: { xs: "center", md: "flex-start" }, columnGap: 2, rowGap: 1, overflowWrap: "anywhere",
                        }}
                    >
                        {badge && <Box component="span" sx={{ display: "inline-flex", "& .MuiChip-root": { fontSize: "0.75em" } }}>{badge}</Box>}
                        {title}
                    </Typography>
                    {!details && control}
                </Stack>
                {details && (
                    <Stack
                        direction="row" useFlexGap spacing={1}
                        sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" } }}
                    >
                        {children}
                        {control}
                    </Stack>
                )}
            </Stack>
            {description && <Typography component="p" sx={{ mb: 2, color: "text.secondary", textAlign: { xs: "center", md: "left" } }}>
                {description}
            </Typography>}
        </>
    );
}
