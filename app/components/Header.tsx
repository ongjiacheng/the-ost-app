import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

export type BreadcrumbItem = {
    label: string;
    to?: string;
};

export type HeaderProps = {
    breadcrumbs: BreadcrumbItem[];
    title: React.ReactNode;
    icon?: React.ReactNode;
    action?: React.ReactNode;
};

export default function Header({ breadcrumbs, title, icon, action }: HeaderProps) {
    return (
        <>
            <Breadcrumbs aria-label="Breadcrumb">
                {breadcrumbs.map((item, index) => {
                    const last = index === breadcrumbs.length - 1;
                    if (last || !item.to) {
                        return (
                            <Typography key={item.label} color="text.primary" aria-current={last ? "page" : undefined}>
                                {item.label}
                            </Typography>
                        );
                    }
                    return (
                        <Link key={item.label} component={RouterLink} to={item.to} underline="hover">
                            {item.label}
                        </Link>
                    );
                })}
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" }, py: 2 }}>
                <Stack
                    direction="row"
                    sx={{
                        alignItems: "center",
                        justifyContent: action
                            ? { xs: "center", sm: "space-between" }
                            : { xs: "center", sm: "flex-start" },
                        flexWrap: "wrap",
                        gap: 1,
                    }}
                >
                    <Typography
                        component="h1"
                        variant="h2"
                        sx={{
                            py: 0,
                            display: "flex",
                            alignItems: "center",
                            justifyContent: { xs: "center", md: "flex-start" },
                            gap: 1,
                        }}
                    >
                        {title}
                        {icon}
                    </Typography>
                    {action}
                </Stack>
            </Box>
        </>
    );
}
