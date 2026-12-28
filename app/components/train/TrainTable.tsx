import { Link as RouterLink } from "react-router";

import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import StationCode from "../StationCode";
import { slugifyStation } from "../../lib/format";

import type { TrainStationType } from "../../types";

export default function TrainTable({ table, lrt }: { table: TrainStationType[]; lrt?: boolean }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table aria-label={lrt ? "LRT stations" : "MRT stations"} sx={{ borderColor: "divider", tableLayout: "fixed", minWidth: 650 }}>
                <TableHead>
                    <TableRow>
                        <TableCell sx={{ width: "15%" }}>Code</TableCell>
                        <TableCell sx={{ width: "35%" }}>English (Malay) Name</TableCell>
                        <TableCell sx={{ width: "20%" }}>Chinese</TableCell>
                        <TableCell sx={{ width: "30%" }}>Tamil</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {table.map(station => {
                        const to = `/station/${encodeURIComponent(slugifyStation(station.english))}`;
                        return (
                            <TableRow key={station.code}>
                                <TableCell>
                                    <Typography variant="body2" sx={{ display: "inline-flex", alignItems: "center", flexWrap: "wrap", gap: 0.5 }}>
                                        {station.code.split(/\s+/).map((text, index) => (
                                            <StationCode key={index} code={text} to={to} />
                                        ))}
                                    </Typography>
                                </TableCell>
                                <TableCell>
                                    <Link component={RouterLink} to={to} underline="hover">
                                        {station.english}{station.malay && `\n(${station.malay})`}
                                    </Link>
                                </TableCell>
                                <TableCell>{station.chinese}</TableCell>
                                <TableCell>{station.tamil}</TableCell>
                            </TableRow>
                        );
                    })}
                </TableBody>
            </Table>
        </Paper>
    );
}
