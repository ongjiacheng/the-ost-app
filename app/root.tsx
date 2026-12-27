import AppBar from "@mui/material/AppBar";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import CssBaseline from "@mui/material/CssBaseline";
import IconButton from '@mui/material/IconButton';
import { ThemeProvider, createTheme } from "@mui/material/styles";
import Toolbar from "@mui/material/Toolbar";
import Typography from "@mui/material/Typography";
import InitColorSchemeScript from "@mui/material/InitColorSchemeScript";

import { isRouteErrorResponse, Link, Links, Meta, Outlet, Scripts, ScrollRestoration, useRouteError } from "react-router";

import walk from './assets/walk.png';
import cycle from './assets/cycle.png';
import mrt from './assets/mrt.png';
import bus from './assets/bus.png';
import lrt from './assets/lrt.png';
import logo from './assets/ost_logo.png';

import '@fontsource/inter/300.css';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/700.css';

const palette = {
    primary: {
        main: "#39887b",
        light: "#8bcbc3",
        dark: "#274c42"
    },
    secondary: {
        main: "#b64449",
        light: "#e6949d",
        dark: "#682f3a"
    },
};

const theme = createTheme({
    cssVariables: { colorSchemeSelector: "data-mui-color-scheme" },
    colorSchemes: { light: { palette }, dark: { palette } },
    components: {
        MuiBreadcrumbs: {
            styleOverrides: {
                ol: ({ theme }) => ({
                    flexWrap: "nowrap", overflowX: "auto", whiteSpace: "nowrap",
                    '& [aria-current="page"]': { fontWeight: 700 },
                    [theme.breakpoints.down("sm")]: { width: "max-content", maxWidth: "100%", marginInline: "auto" }
                })
            }
        },
        MuiLink: {
            styleOverrides: {
                root: ({ theme }) => [
                    { color: theme.palette.primary.dark },
                    theme.applyStyles("dark", { color: theme.palette.primary.light })
                ]
            }
        },
        MuiContainer: {
            styleOverrides: {
                root: {
                    paddingTop: 8,
                    paddingBottom: 8,
                    paddingLeft: 0,
                    paddingRight: 0,
                    textAlign: "center"
                }
            }
        },
        MuiTableCell: {
            styleOverrides: {
                root: {
                    paddingTop: 6,
                    paddingBottom: 6,
                    paddingLeft: 6,
                    paddingRight: 6,
                    whiteSpace: "pre-wrap"
                }
            }
        },
        MuiToggleButton: {
            styleOverrides: { root: { textTransform: "none" }, sizeSmall: { fontSize: "1rem" } }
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
            }
        }
    },
    typography: { fontFamily: '"Inter", sans-serif' },
});

function Header() {
    return (
        <AppBar position="relative">
            <Toolbar sx={{ bgcolor: "primary.dark" }}>
                <Container sx={{ px: { xs: 1, sm: 2 }, py: 0 }}>
                    <Box component="header" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <IconButton component={Link} to="/" aria-label="Home" sx={{ borderRadius: "10%" }}>
                            <Box component="img" src={logo} alt="OST Logo" sx={{ width: 120, height: 32 }} />
                        </IconButton>
                        <Box>
                            <IconButton component={Link} to="/walk" aria-label="Walk" sx={{ p: 0.5 }}>
                                <Box component="img" src={walk} alt="Walk" sx={{ width: 32, height: 32 }} />
                            </IconButton>
                            <IconButton component={Link} to="/cycle" aria-label="Cycle" sx={{ p: 0.5 }}>
                                <Box component="img" src={cycle} alt="Cycle" sx={{ width: 32, height: 32 }} />
                            </IconButton>
                            <IconButton component={Link} to="/mrt" aria-label="MRT" sx={{ p: 0.5 }}>
                                <Box component="img" src={mrt} alt="MRT" sx={{ width: 32, height: 32 }} />
                            </IconButton>
                            <IconButton component={Link} to="/bus" aria-label="Bus" sx={{ p: 0.5 }}>
                                <Box component="img" src={bus} alt="Bus" sx={{ width: 32, height: 32 }} />
                            </IconButton>
                            <IconButton component={Link} to="/lrt" aria-label="LRT" sx={{ p: 0.5 }}>
                                <Box component="img" src={lrt} alt="LRT" sx={{ width: 32, height: 32 }} />
                            </IconButton>
                        </Box>
                    </Box>
                </Container>
            </Toolbar>
        </AppBar>
    );
}

export function links() {
    return [
        { rel: "icon", href: "/favicon.png", type: "image/png" },
    ];
}

export function meta() {
    return [{ title: "One Stop Transport" }];
}

export function Layout({
    children,
}: {
    children: React.ReactNode;
}) {
    return (
        <html lang="en" suppressHydrationWarning>
            <head>
                <meta charSet="UTF-8" />
                <meta name="viewport" content="width=device-width, initial-scale=1.0" />
                <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6041828430467042" crossOrigin="anonymous"></script>
                <Meta />
                <Links />
            </head>
            <body>
                <InitColorSchemeScript defaultMode="system" />
                {children}
                <ScrollRestoration />
                <Scripts />
            </body>
        </html>
    );
}

export default function Root() {
    return (
        <ThemeProvider theme={theme} defaultMode="system">
            <CssBaseline enableColorScheme />
            <Box sx={{ height: "100vh", display: "flex", flexDirection: "column" }}>
                <Header />
                <Container component="main" sx={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", px: { xs: 1, sm: 2 } }}>
                    <Outlet />
                </Container>
            </Box>
        </ThemeProvider>
    );
}

export function ErrorBoundary() {
    const error = useRouteError();
    const notFound = isRouteErrorResponse(error) && error.status === 404;

    return (
        <ThemeProvider theme={theme} defaultMode="system">
            <CssBaseline enableColorScheme />
            <Box sx={{ minHeight: "100vh", display: "flex", flexDirection: "column" }}>
                <Header />
                <Container component="main" sx={{ flexGrow: 1, py: 6, px: { xs: 1, sm: 2 } }}>
                    <Typography component="h1" variant="h3">
                        {notFound ? "Page not found" : "Something went wrong"}
                    </Typography>
                    <Typography sx={{ mb: 3 }}>
                        {notFound ? "We couldn't find this page." : "We couldn't load this page. Please try again."}
                    </Typography>
                    <Button component={Link} to="/" variant="contained">Go to home</Button>
                </Container>
            </Box>
        </ThemeProvider>
    );
}
