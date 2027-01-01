import { Link as RouterLink } from "react-router";
import { Link, Paper, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { nodeHref } from "../../lib/transport";
import StationCaplet from "../caplet/StationCaplet";
import type { TrainStation } from "../../lib/train/types";

export default function TrainTable({ table, lrt }: { table: TrainStation[]; lrt?: boolean }) {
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
                        const to = nodeHref("station", station.english);
                        return (
                            <TableRow key={station.code}>
                                <TableCell>
                                    <Typography variant="body2" sx={{ display: "inline-flex", alignItems: "center" }}>
                                        <StationCaplet code={station.code} to={to} />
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
