import { PageLink as RouterLink } from "./PageLink";
import { Children } from "react";
import { Breadcrumbs, Link, Stack, Typography } from "@mui/material";

type BreadcrumbItem = { label: string; to?: string; };

type Props = {
    breadcrumbs: BreadcrumbItem[]; title: React.ReactNode; badge?: React.ReactNode; description?: React.ReactNode; action?: React.ReactNode;
    children?: React.ReactNode;
};

export default function Header({ breadcrumbs, title, badge, description, action, children }: Props) {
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
                        <Link key={item.label} component={RouterLink} to={item.to} underline="hover">{item.label}</Link>
                    );
                })}
            </Breadcrumbs>
            <Stack sx={{ textAlign: { xs: "center", md: "left" }, py: 1, gap: 1 }}>
                <Stack direction="row" sx={{ flexWrap: "wrap", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                    <Typography
                        component="h1" variant="h3"
                        sx={{
                            py: 0, display: "flex", flexWrap: "wrap", alignItems: "center",
                            justifyContent: { xs: "center", md: "flex-start" }, gap: 1, overflowWrap: "anywhere",
                        }}
                    >
                        {badge}
                        {title}
                    </Typography>
                    {!details && control}
                </Stack>
                {details && (
                    <Stack direction="row" sx={{
                        flexWrap: "wrap", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: 1,
                        "& .MuiChip-root": { borderRadius: 1, fontSize: "1rem" },
                    }}>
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
