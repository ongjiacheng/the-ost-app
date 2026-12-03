import Container from '@mui/material/Container';
import DirectionsBusIcon from '@mui/icons-material/DirectionsBus';
import Box from '@mui/material/Box';
import Breadcrumbs from '@mui/material/Breadcrumbs';
import Link from '@mui/material/Link'
import Paper from '@mui/material/Paper';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableRow from '@mui/material/TableRow';
import Stack from '@mui/material/Stack';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';

import { Link as RouterLink, useSearchParams } from "react-router";

import busPackage from "../assets/bus_package.json";
import busType from "../assets/bus_type.json";

export function meta() {
    return [{ title: "Bus Services | One Stop Transport" }];
}

export default function Buses() {
    const [searchParams, setSearchParams] = useSearchParams();
    const view = searchParams.get("view") === "package" ? "package" : "type";
    const operator = searchParams.get("operator");
    return (
        <Container sx={{ pb: 2 }}>
            <Breadcrumbs aria-label="Breadcrumb">
                <Link component={RouterLink} to="/" underline="hover">Home</Link>
                <Typography color="text.primary" aria-current="page">Bus</Typography>
            </Breadcrumbs>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} sx={{ alignItems: { xs: "center", sm: "flex-start", md: "center" }, justifyContent: "space-between", textAlign: { xs: "center", sm: "left" }, py: 2 }}>
                <Box>
                    <Typography component="h1" variant="h2" sx={{ py: 0, display: "flex", alignItems: "center", justifyContent: { xs: "center", sm: "flex-start" }, gap: 1 }}>
                        Bus<DirectionsBusIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    </Typography>
                    <Typography color="text.secondary" sx={{ mt: 1 }}>Explore bus services by type or package.</Typography>
                </Box>
                <ToggleButtonGroup aria-label="Group bus services by" sx={{ flexShrink: 0 }} value={view} size="small" exclusive onChange={(_, view) => { if (view) setSearchParams({ view }); }}>
                    <ToggleButton value="type">By Type / Number</ToggleButton>
                    <ToggleButton value="package">By Package / Operator</ToggleButton>
                </ToggleButtonGroup>
            </Stack>
            {view === "package" &&
                busPackage.filter(pack => !operator || pack.operator === operator).map(pack => (
                    <Box component="section" key={pack.name} id={`package-${pack.name}`} sx={{ mt: 1 }}>
                        <Typography component="h2" variant="h5" sx={{ mb: 1 }}>{pack.name} Bus Package</Typography>
                        <Typography color="text.secondary" sx={{ mb: 1 }}>Operated by {pack.operator} from {pack.depot} Bus Depot</Typography>
                        <BusTable table={pack.services} />
                    </Box>
                ))
            }
            {view === "type" && (
                busType.map(type => (
                    <Box component="section" key={type.name} id={`type-${type.name}`} sx={{ mt: 1 }}>
                        <Typography component="h2" variant="h5" sx={{ mb: 1 }}>{type.name}</Typography>
                        <BusTable table={type.services} />
                    </Box>
                ))
            )}
        </Container>
    )
}

function BusTable(props: { table: (string | null)[][] }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table>
                <TableBody>
                    {props.table.map((row, rowNo) => (
                        <TableRow key={rowNo}>
                            {row.map((col, colNo) => (
                                <TableCell align="center" key={colNo} sx={{ fontSize: { xs: "0.8rem", sm: "0.9rem", md: "1rem" } }}>
                                    {col
                                        ? (/\d/.test(col)
                                            ? <Link component={RouterLink} to={`${col}`} underline="hover">{col}</Link>
                                            : col)
                                        : ""}
                                </TableCell>
                            ))}
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Paper>
    )
}
