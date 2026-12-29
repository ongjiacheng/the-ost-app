import { Link as RouterLink } from "react-router";

import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import StopCaplet from "../StopCaplet";

export type StationStopsProps = { stops: { code: string; name: string; exits: string[]; services: string[][] }[]; };

export default function StationStops({ stops }: StationStopsProps) {
    return (
        <Stack component="section">
            {!stops.length ? <Typography>Bus Stops Unavailable</Typography> : (
                <Table size="small" aria-label="Nearby bus stops">
                    <TableHead>
                        <TableRow>
                            <TableCell sx={{ width: "11.5em", minWidth: "11.5em" }}>Bus Stop</TableCell>
                            <TableCell sx={{ minWidth: "4.75em", px: "0.5em" }}>Exit</TableCell>
                            <TableCell>Bus Services</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        {stops.map(stop => (
                            <TableRow key={stop.code}>
                                <TableCell component="th" scope="row">
                                    <Link component={RouterLink} to={`/stop/${stop.code}`} underline="hover">
                                        <Stack component="span" direction="row" sx={{ gap: 0.5 }}><StopCaplet code={stop.code} /></Stack>
                                        {stop.name}
                                    </Link>
                                </TableCell>
                                <TableCell sx={{ px: "0.5em" }}>
                                    <Stack direction="row" sx={{ flexWrap: "wrap", gap: "0.25em" }}>
                                        {stop.exits.flatMap(exit => exit.split("/")).map(exit => (
                                            <Chip
                                                key={exit}
                                                size="small"
                                                label={exit}
                                                sx={{
                                                    fontSize: "1em",
                                                    width: "1.75em",
                                                    height: "1.75em",
                                                    borderRadius: "0.25em",
                                                    "& .MuiChip-label": { px: 0 },
                                                    bgcolor: "#F8D45E",
                                                    color: "#222",
                                                }}
                                            />
                                        ))}
                                    </Stack>
                                </TableCell>
                                <TableCell>
                                    {stop.services.map(group => (
                                        <Typography
                                            component="span"
                                            variant="inherit"
                                            key={group[0]}
                                            sx={{ display: "inline-block", whiteSpace: "nowrap", mr: 1.5 }}
                                        >
                                            {group.map((service, i) => (
                                                <Link key={service} component={RouterLink} to={`/bus/${service}`} underline="hover">
                                                    {i ? service.replace(/^\d+/, "/") : service}
                                                </Link>
                                            ))}
                                        </Typography>
                                    ))}
                                    {!stop.services.length && "—"}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            )}
        </Stack>
    );
}
