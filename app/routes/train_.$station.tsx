import Container from "@mui/material/Container";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Link from "@mui/material/Link";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";

import mrt from "../assets/mrt_stations.json";
import lrt from "../assets/lrt_stations.json";

import { lineMap } from "../types";
import type { TrainStationType } from "../types";
import type { Route } from "./+types/train_.$station";

export async function loader({ params }: Route.LoaderArgs) {
    const match = mrt
        .concat(lrt)
        .flatMap(line => line.stations)
        .filter(station => station.url === params.station) as TrainStationType[];
    const master = {
        ...match[0],
        codes: match.map(station => station.code)
    };

    return { master };
}

export function meta({ loaderData }: Route.MetaArgs) {
    return [{ title: `${loaderData.master.codes.join(" ")} ${loaderData.master.english} | One Stop Transport` }];
}

export default function Train({
    loaderData: { master }
}: Route.ComponentProps) {
    return (
        <Container>
            <Breadcrumbs aria-label="Breadcrumb" sx={{ textAlign: "left" }}>
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                {mrt.some(line => line.stations.some(station => station.url === master.url))
                    ? <Link component={RouterLink} to="/train/mrt" underline="hover">MRT Stations</Link>
                    : <Link component={RouterLink} to="/train/lrt" underline="hover">LRT Stations</Link>}
                <Typography color="text.primary" aria-current="page">{master.english}</Typography>
            </Breadcrumbs>
            <Box sx={{ py: 2, textAlign: { xs: "center", sm: "left" } }}>
                <Typography component="h1" variant="h3" sx={{ py: 0 }}>
                    {master.codes.map(code =>
                        <Typography component="span" key={code} variant="inherit" sx={{ color: lineMap[code.slice(0, 2)] }}>
                            {`${code} `}
                        </Typography>
                    )}{master.english}
                </Typography>
            </Box>
            Useful information to come!
        </Container>
    );
}