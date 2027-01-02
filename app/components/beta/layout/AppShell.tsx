import { Box, Container, CssBaseline } from "@mui/material";
import { ThemeProvider } from "@mui/material/styles";
import NavBar from "./NavBar";
import { theme } from "./theme";

export default function AppShell({ children, fullHeight = true }: { children: React.ReactNode; fullHeight?: boolean }) {
    return (
        <ThemeProvider theme={theme} defaultMode="system">
            <CssBaseline enableColorScheme />
            <Box sx={{ ...(fullHeight ? { height: "100dvh" } : { minHeight: "100dvh" }), display: "flex", flexDirection: "column" }}>
                <NavBar />
                <Container
                    component="main" maxWidth="xl"
                    sx={fullHeight
                        ? { flex: 1, minHeight: 0, display: "flex", flexDirection: "column", px: { xs: 1.5, sm: 3 } }
                        : { flexGrow: 1, py: 6, px: { xs: 1.5, sm: 3 } }}
                >
                    {children}
                </Container>
            </Box>
        </ThemeProvider>
    );
}
