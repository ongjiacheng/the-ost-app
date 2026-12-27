import { Link as RouterLink } from "react-router";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import SubwayIcon from "@mui/icons-material/Subway";
import stations from "../assets/stations.json";
import type { Route } from "./+types/mrt";
import { LineSelector, RailMap, RailTable } from "./line.$line";

export { loader } from "./line.$line";

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export default function MRT({ loaderData }: Route.ComponentProps) {
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">MRT</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", md: "left" }, py: 2 }}>
                <Stack direction="row" sx={{ alignItems: "center", justifyContent: { xs: "center", sm: "space-between" }, flexWrap: "wrap", gap: 1 }}>
                    <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", md: "flex-start" }, gap: 1 }}>
                        MRT<SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    </Typography>
                    <LineSelector lrt={false} />
                </Stack>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore MRT stations by line.</Typography>
            </Box>
            <RailMap {...loaderData} />
            {stations.filter(group => group.line.endsWith(" MRT Line")).map(group => (
                <Stack component="section" key={group.line} sx={{ mt: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{group.line}</Typography>
                    <RailTable table={group.stations} />
                </Stack>
            ))}
        </Container>
    );
}
