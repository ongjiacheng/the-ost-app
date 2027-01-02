import { Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import { sources } from "../../../lib/beta/datacaller/sources";
import UpdateButton from "./UpdateButton";
import type { Updates } from "../../../lib/datacaller/types";

export default function UpdateTable({ secret, updated }: { secret: string; updated: Updates }) {
    return (
        <Stack spacing={2} sx={{ mt: 4 }}>
            <TableContainer sx={{ maxWidth: "100%", overflowX: "auto" }}>
                <Table size="small">
                    <TableHead>
                        <TableRow><TableCell>Data Source</TableCell><TableCell>Last Updated</TableCell><TableCell>Actions</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {sources.map(source => (
                            <TableRow key={source.key}>
                                <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>{source.name}</TableCell>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {updated[source.key] ? new Date(updated[source.key]).toLocaleString() : "Unknown"}
                                </TableCell>
                                <TableCell><UpdateButton source={source} secret={secret} /></TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Stack>
    );
}
