import { AppBar, Box, Container, CssBaseline, IconButton, Toolbar } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import bus from "../../../assets/bus.png";
import cycle from "../../../assets/cycle.png";
import lrt from "../../../assets/lrt.png";
import mrt from "../../../assets/mrt.png";
import logo from "../../../assets/ost_logo.png";
import walk from "../../../assets/walk.png";
import { PageLink as Link } from "./PageLink";
import { theme } from "./theme";

const nav = [
    { to: "/walk", label: "Walk", icon: walk },
    { to: "/cycle", label: "Cycle", icon: cycle },
    { to: "/mrt", label: "MRT", icon: mrt },
    { to: "/bus", label: "Bus", icon: bus },
    { to: "/lrt", label: "LRT", icon: lrt },
] as const;

export default function AppShell({ fullHeight = true, children }: { fullHeight?: boolean; children: React.ReactNode }) {
    return (
        <ThemeProvider theme={theme} defaultMode="system">
            <CssBaseline enableColorScheme />
            <Box sx={{ ...(fullHeight ? { height: "100dvh" } : { minHeight: "100dvh" }), display: "flex", flexDirection: "column" }}>
                <AppBar position="relative">
                    <Toolbar disableGutters sx={{ bgcolor: "primary.dark" }}>
                        <Container maxWidth="xl" sx={{ px: { xs: 1, sm: 2 }, py: 0 }}>
                            <Box component="header" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                                <IconButton component={Link} to="/" aria-label="Home" sx={{ borderRadius: 1 }}>
                                    <Box
                                        component="img" src={logo} alt="OST logo"
                                        sx={{ width: { xs: "2rem", sm: "auto" }, height: "2rem", objectFit: "cover", objectPosition: "left" }}
                                    />
                                </IconButton>
                                <Box sx={{ display: "flex", flexShrink: 0 }}>
                                    {nav.map(item => (
                                        <IconButton key={item.to} component={Link} to={item.to} aria-label={item.label} sx={{ p: 0.5 }}>
                                            <Box component="img" src={item.icon} alt={item.label} sx={{ width: "2rem", height: "2rem" }} />
                                        </IconButton>
                                    ))}
                                </Box>
                            </Box>
                        </Container>
                    </Toolbar>
                </AppBar>
                <Container
                    component="main" maxWidth="xl"
                    sx={fullHeight
                        ? {
                            flex: 1, minHeight: 0, display: "flex", flexDirection: "column", px: { xs: 1.5, sm: 3 }, pb: 0,
                            "&::after": { content: '""', display: "block", flexShrink: 0, height: "1rem" },
                        }
                        : { flexGrow: 1, py: 6, px: { xs: 1.5, sm: 3 } }}
                >
                    {children}
                </Container>
            </Box>
        </ThemeProvider>
    );
}
