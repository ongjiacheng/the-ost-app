import { Link as RouterLink } from "react-router";

import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";

export default function BusTable({ table }: { table: (string | null)[][] }) {
    return (
        <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
            <Table>
                <TableBody>
                    {table.map((row, i) => (
                        <TableRow key={i}>
                            {row.map((col, j) => (
                                <TableCell align="center" key={j} sx={{ fontSize: { xs: "0.8rem", sm: "0.9rem", md: "1rem" } }}>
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
    );
}
