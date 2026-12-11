import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";

import stations from "../assets/stations.json";

import { lineMap } from "../types";
import type { TrainStationType } from "../types";
import type { Route } from "./+types/station_.$station";

export async function loader({ params }: Route.LoaderArgs) {
    const match = stations
        .flatMap(line => line.stations)
        .filter(station => station.english.toLowerCase().replace(/[()[\]{}]/g, "").replace(/[\s–—-]+/g, "-").replace(/^-|-$/g, "") === params.station) as TrainStationType[];
    if (!match.length) throw new Response("Station not found", { status: 404 });
    const master = {
        ...match[0],
        codes: match.map(station => station.code)
    };

    return { master };
}

export function meta({ loaderData }: Route.MetaArgs) {
    if (!loaderData) return [{ title: "Station Not Found | One Stop Transport" }];
    return [{ title: `${loaderData.master.codes.join(" ")} ${loaderData.master.english} | One Stop Transport` }];
}

export default function Station({
    loaderData: { master }
}: Route.ComponentProps) {
    return (
        <Container>
            <Breadcrumbs aria-label="Breadcrumb" sx={{ textAlign: "left" }}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                {stations.some(line => line.line.endsWith(" MRT Line") && line.stations.some(station => station.english === master.english))
                    ? <Link component={RouterLink} to="/mrt" underline="hover">MRT</Link>
                    : <Link component={RouterLink} to="/lrt" underline="hover">LRT</Link>}
                <Typography color="text.primary" aria-current="page">{master.english}</Typography>
            </Breadcrumbs>
            <Box sx={{ py: 2, textAlign: { xs: "center", sm: "left" } }}>
                <Typography component="h1" variant="h3" sx={{ py: 0 }}>
                    {master.codes.map(code =>
                        <Typography component="span" key={code} variant="inherit" sx={{ color: `light-dark(${lineMap[code.slice(0, 2)]?.light ?? "#999999"}, ${lineMap[code.slice(0, 2)]?.dark ?? "#999999"})` }}>
                            {`${code} `}
                        </Typography>
                    )}{master.english}
                </Typography>
            </Box>
            Useful information to come!
        </Container>
    );
}