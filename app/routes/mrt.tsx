import Container from '@mui/material/Container';
import SubwayIcon from '@mui/icons-material/Subway';
import Box from '@mui/material/Box';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link'
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import { Link as RouterLink } from "react-router";

import stations from "../assets/stations.json";
import type { TrainStationType } from "../types";
import { lineMap } from "../types";

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export default function MRT() {
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">MRT</Typography>
            </Breadcrumbs>
            <Box sx={{ textAlign: { xs: "center", sm: "left" }, py: 2 }}>
                <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", sm: "flex-start" }, gap: 1 }}>
                    MRT<SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                </Typography>
                <Typography color="text.secondary" sx={{ mt: 1 }}>Explore MRT stations by line.</Typography>
            </Box>
            {stations.filter(line => line.line.endsWith(" MRT Line")).map(line => (
                <Box component="section" key={line.line} sx={{ mt: 1, mb: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{line.line}</Typography>
                    <MRTTable line={line.stations} />
                </Box>
            ))
            }
        </Container>
    )
}

function MRTTable(props: { line: TrainStationType[] }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table aria-label="MRT stations" sx={{ py: 1, borderColor: "divider", tableLayout: "fixed", minWidth: 650 }}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={{ width: "15%" }}>Code</TableCell>
                        <TableCell sx={{ width: "35%" }}>English (Malay) Name</TableCell>
                        <TableCell sx={{ width: "20%" }}>Chinese</TableCell>
                        <TableCell sx={{ width: "30%" }}>Tamil</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {props.line.map(station => (
                        <TableRow key={station.english}>
                            <TableCell>
                                <Typography variant="body2" sx={{color: lineMap[station.code.slice(0, 2)]}}>
                                    {station.code}
                                </Typography>
                            </TableCell>
                            <TableCell>
                                <Link component={RouterLink} to={`/train/${station.url}`} underline="hover">
                                    {station.english} {station.malay && `\n(${station.malay})`}
                                </Link>
                            </TableCell>
                            <TableCell>{station.chinese}</TableCell>
                            <TableCell>{station.tamil}</TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Paper>
    )
}
