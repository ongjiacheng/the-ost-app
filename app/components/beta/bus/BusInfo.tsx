import { Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import type { BusService } from "../../../lib/bus/types";

export default function BusInfo({ service }: { service: BusService }) {
    return (
        <Table aria-label="Bus service frequency in minutes" sx={{ minWidth: 480 }}>
            <TableHead>
                <TableRow>
                    <TableCell align="left">Frequency (Minutes)</TableCell>
                    <TableCell align="center"><Typography>AM Peak</Typography></TableCell>
                    <TableCell align="center"><Typography>AM Off-Peak</Typography></TableCell>
                    <TableCell align="center"><Typography>PM Peak</Typography></TableCell>
                    <TableCell align="center"><Typography>PM Off-Peak</Typography></TableCell>
                </TableRow>
            </TableHead>
            <TableBody>
                <TableRow>
                    <TableCell component="th" scope="row">Scheduled Interval</TableCell>
                    <TableCell align="center"><Typography>{service.AM_Peak_Freq}</Typography></TableCell>
                    <TableCell align="center"><Typography>{service.AM_Offpeak_Freq}</Typography></TableCell>
                    <TableCell align="center"><Typography>{service.PM_Peak_Freq}</Typography></TableCell>
                    <TableCell align="center"><Typography>{service.PM_Offpeak_Freq}</Typography></TableCell>
                </TableRow>
            </TableBody>
        </Table>
    );
}
