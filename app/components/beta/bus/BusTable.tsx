import { PageLink as RouterLink } from "../layout/PageLink";
import { serviceHref } from "../../../lib/transport";
import { Link, Paper, Table, TableBody, TableCell, TableRow } from "@mui/material";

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
                                            ? <Link component={RouterLink} to={serviceHref({ mode: "bus", code: col })} underline="hover">{col}</Link>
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
