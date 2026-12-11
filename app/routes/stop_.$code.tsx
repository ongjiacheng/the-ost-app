import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";
import type { FeatureCollection, Point } from "geojson";

import type { Route } from "./+types/stop_.$code";

export async function loader({ params }: Route.LoaderArgs) {
    if (!/^\d{5}$/.test(params.code)) throw new Response("Bus stop not found", { status: 404 });
    const response = await fetch("https://storage.googleapis.com/the-ost-app/bus.geojson");
    if (!response.ok) throw new Response("Failed to fetch bus stops", { status: response.status });
    const stops = await response.json() as FeatureCollection<Point, { code: string; name: string }>;
    const stop = stops.features.find(feature => feature.properties.code === params.code);
    if (!stop) throw new Response("Bus stop not found", { status: 404 });
    return { stop: stop.properties };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Bus Stop Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.stop.code} ${loaderData.stop.name} | One Stop Transport` }];
}

export default function Stop({ loaderData: { stop } }: Route.ComponentProps) {
    return (
        <Container>
            <Breadcrumbs aria-label="Breadcrumb" sx={{ textAlign: "left" }}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Link component={RouterLink} to="/bus" underline="hover">Bus</Link>
                <Typography color="text.primary" aria-current="page">{stop.code}</Typography>
            </Breadcrumbs>
            <Box sx={{ py: 2, textAlign: { xs: "center", sm: "left" } }}>
                <Typography component="h1" variant="h3" sx={{ py: 0 }}>
                    {stop.name}
                </Typography>
            </Box>
            Useful information to come!
        </Container>
    );
}
