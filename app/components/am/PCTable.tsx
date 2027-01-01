import { Link as RouterLink } from "react-router";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import { Link, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableRow, Typography } from "@mui/material";
import type { FeatureCollection } from "geojson";
import { buildPCIndex, pcHref } from "../../lib/pc/catalog";

export default function PCTable({ network }: { network: FeatureCollection }) {
    return (
        <Stack component="section" sx={{ textAlign: "left" }}>
            <Typography component="h2" variant="h5" sx={{ mt: 3, mb: 1, textAlign: "center" }}>Park Connectors</Typography>
            <TableContainer
                component={Paper} tabIndex={0} role="region" aria-label="Park Connectors"
                sx={{ maxHeight: "80dvh", overflowY: "auto", scrollBehavior: "smooth", bgcolor: "action.hover" }}
            >
                <Table aria-label="PCs">
                    <TableBody>
                        {buildPCIndex(network).map(([id, name]) => (
                            <TableRow key={id} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link
                                        component={RouterLink} to={pcHref(id)} underline="none"
                                        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}
                                    >
                                        {name}<ArrowForwardIcon fontSize="small" aria-hidden="true" />
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Stack>
    );
}
