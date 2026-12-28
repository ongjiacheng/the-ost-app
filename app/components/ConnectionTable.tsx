import { Link as RouterLink } from "react-router";

import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import { slugifyStation } from "../lib/format";
import StationCode from "./StationCode";

export type ConnectionRow = {
    name: string;
    code?: string;
    services: string[][];
};

export type ConnectionTableProps = {
    heading: string;
    ariaLabel: string;
    rows: ConnectionRow[];
    serviceHref: (service: string) => string;
};

export default function ConnectionTable({ heading, ariaLabel, rows, serviceHref }: ConnectionTableProps) {
    return (
        <Stack component="section">
            <Table size="small" aria-label={ariaLabel}>
                <TableHead>
                    <TableRow>
                        <TableCell>{heading}</TableCell>
                        <TableCell>Bus Services</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {!rows.length && <TableRow><TableCell colSpan={2}>—</TableCell></TableRow>}
                    {rows.map(row => (
                        <TableRow key={row.name}>
                            <TableCell component="th" scope="row">
                                {row.code ? (
                                    <Link
                                        component={RouterLink}
                                        to={`/station/${slugifyStation(row.name)}`}
                                        underline="hover"
                                        sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em", whiteSpace: "nowrap" }}
                                    >
                                        <Stack component="span" direction="row" sx={{ gap: 0.5 }}>
                                            {row.code.split(/\s+/).map(code => <StationCode key={code} code={code} />)}
                                        </Stack>
                                        {row.name}
                                    </Link>
                                ) : row.name}
                            </TableCell>
                            <TableCell>
                                {row.services.map(group => (
                                    <Typography component="span" variant="inherit" key={group[0]} sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}>
                                        {group.map((service, i) => (
                                            <Link key={service} component={RouterLink} to={serviceHref(service)} underline="hover">
                                                {i ? service.replace(/^\d+/, "/") : service}
                                            </Link>
                                        ))}
                                    </Typography>
                                ))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </Stack>
    );
}
