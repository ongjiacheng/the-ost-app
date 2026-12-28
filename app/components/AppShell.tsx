import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import CssBaseline from "@mui/material/CssBaseline";
import IconButton from "@mui/material/IconButton";
import { ThemeProvider, createTheme } from "@mui/material/styles";
import Toolbar from "@mui/material/Toolbar";
import { Link } from "react-router";

import walk from "../assets/walk.png";
import cycle from "../assets/cycle.png";
import mrt from "../assets/mrt.png";
import bus from "../assets/bus.png";
import lrt from "../assets/lrt.png";
import logo from "../assets/ost_logo.png";

const palette = {
    primary: {
        main: "#39887b",
        light: "#8bcbc3",
        dark: "#274c42",
    },
    secondary: {
        main: "#b64449",
        light: "#e6949d",
        dark: "#682f3a",
    },
};

const theme = createTheme({
    cssVariables: { colorSchemeSelector: "data-mui-color-scheme" },
    colorSchemes: { light: { palette }, dark: { palette } },
    components: {
        MuiBreadcrumbs: {
            styleOverrides: {
                ol: ({ theme }) => ({
                    flexWrap: "nowrap",
                    overflowX: "auto",
                    whiteSpace: "nowrap",
                    '& [aria-current="page"]': { fontWeight: 700 },
                    [theme.breakpoints.down("sm")]: { width: "max-content", maxWidth: "100%", marginInline: "auto" },
                }),
            },
        },
        MuiLink: {
            styleOverrides: {
                root: ({ theme }) => [
                    { color: theme.palette.primary.dark },
                    theme.applyStyles("dark", { color: theme.palette.primary.light }),
                ],
            },
        },
        MuiContainer: {
            styleOverrides: {
                root: {
                    paddingTop: 8,
                    paddingBottom: 8,
                    paddingLeft: 0,
                    paddingRight: 0,
                    textAlign: "center",
                },
            },
        },
        MuiTableCell: {
            styleOverrides: {
                root: {
                    paddingTop: 6,
                    paddingBottom: 6,
                    paddingLeft: 6,
                    paddingRight: 6,
                    whiteSpace: "pre-wrap",
                },
            },
        },
        MuiToggleButton: {
            styleOverrides: { root: { textTransform: "none" }, sizeSmall: { fontSize: "1rem" } },
        },
        MuiTypography: {
            styleOverrides: {
                root: { "&:is(h1)": { fontWeight: 700 } },
                h1: { fontWeight: 700, paddingTop: 16, paddingBottom: 16 },
                h2: { fontWeight: 700, paddingTop: 16, paddingBottom: 16 },
                h3: { fontWeight: 700, paddingTop: 8, paddingBottom: 8 },
                h4: { fontWeight: 700, paddingTop: 8, paddingBottom: 8 },
                h5: { fontWeight: 700, paddingTop: 4, paddingBottom: 4 },
                h6: { fontWeight: 700, paddingTop: 4, paddingBottom: 4 },
            },
        },
    },
    typography: { fontFamily: '"Inter", sans-serif' },
});

const nav = [
    { to: "/walk", label: "Walk", icon: walk },
    { to: "/cycle", label: "Cycle", icon: cycle },
    { to: "/mrt", label: "MRT", icon: mrt },
    { to: "/bus", label: "Bus", icon: bus },
    { to: "/lrt", label: "LRT", icon: lrt },
] as const;

function NavBar() {
    return (
        <AppBar position="relative">
            <Toolbar sx={{ bgcolor: "primary.dark" }}>
                <Container sx={{ px: { xs: 1, sm: 2 }, py: 0 }}>
                    <Box component="header" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <IconButton component={Link} to="/" aria-label="Home" sx={{ borderRadius: "10%" }}>
                            <Box component="img" src={logo} alt="OST Logo" sx={{ width: 120, height: 32 }} />
                        </IconButton>
                        <Box>
                            {nav.map(item => (
                                <IconButton key={item.to} component={Link} to={item.to} aria-label={item.label} sx={{ p: 0.5 }}>
                                    <Box component="img" src={item.icon} alt={item.label} sx={{ width: 32, height: 32 }} />
                                </IconButton>
                            ))}
                        </Box>
                    </Box>
                </Container>
            </Toolbar>
        </AppBar>
    );
}

export default function AppShell({
    children,
    fullHeight = true,
}: {
    children: React.ReactNode;
    fullHeight?: boolean;
}) {
    return (
        <ThemeProvider theme={theme} defaultMode="system">
            <CssBaseline enableColorScheme />
            <Box sx={{ ...(fullHeight ? { height: "100vh" } : { minHeight: "100vh" }), display: "flex", flexDirection: "column" }}>
                <NavBar />
                <Container
                    component="main"
                    sx={fullHeight
                        ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", px: { xs: 1, sm: 2 } }
                        : { flexGrow: 1, py: 6, px: { xs: 1, sm: 2 } }}
                >
                    {children}
                </Container>
            </Box>
        </ThemeProvider>
    );
}
