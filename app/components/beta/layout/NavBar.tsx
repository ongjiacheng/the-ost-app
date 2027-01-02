import { PageLink as Link } from "./PageLink";
import { AppBar, Box, Container, IconButton, Toolbar } from "@mui/material";
import bus from "../../../assets/bus.png";
import cycle from "../../../assets/cycle.png";
import lrt from "../../../assets/lrt.png";
import mrt from "../../../assets/mrt.png";
import logo from "../../../assets/ost_logo.png";
import walk from "../../../assets/walk.png";

const nav = [
    { to: "/walk", label: "Walk", icon: walk },
    { to: "/cycle", label: "Cycle", icon: cycle },
    { to: "/mrt", label: "MRT", icon: mrt },
    { to: "/bus", label: "Bus", icon: bus },
    { to: "/lrt", label: "LRT", icon: lrt },
] as const;

export default function NavBar() {
    return (
        <AppBar position="relative">
            <Toolbar disableGutters sx={{ bgcolor: "primary.dark" }}>
                <Container maxWidth="xl" sx={{ px: { xs: 1, sm: 2 }, py: 0 }}>
                    <Box component="header" sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                        <IconButton component={Link} to="/" aria-label="Home" sx={{ borderRadius: "10%" }}>
                            <Box
                                component="img" src={logo} alt="OST logo"
                                sx={{ width: { xs: 32, sm: 117 }, height: 32, objectFit: "cover", objectPosition: "left" }}
                            />
                        </IconButton>
                        <Box sx={{ display: "flex", flexShrink: 0 }}>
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
