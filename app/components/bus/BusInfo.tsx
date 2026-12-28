import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import type { BusServiceType } from "../../types";

export default function BusInfo({ service }: { service: BusServiceType }) {
    return (
        <Table>
            <TableHead>
                <TableRow>
                    <TableCell align="center">
                        <Typography>
                            {service.LoopDesc
                                ? `${service.OriginName} ↺ ${service.LoopDesc}`
                                : `${service.OriginName} → ${service.DestinationName}`}
                        </Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>AM Peak</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>AM Off Peak</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>PM Peak</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>PM Off Peak</Typography>
                    </TableCell>
                </TableRow>
            </TableHead>
            <TableBody>
                <TableRow>
                    <TableCell align="center">
                        <Typography>Frequency (minutes)</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.AM_Peak_Freq}</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.AM_Offpeak_Freq}</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.PM_Peak_Freq}</Typography>
                    </TableCell>
                    <TableCell align="center">
                        <Typography>{service.PM_Offpeak_Freq}</Typography>
                    </TableCell>
                </TableRow>
            </TableBody>
        </Table>
    );
}
