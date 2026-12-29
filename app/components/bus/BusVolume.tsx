import { useEffect, useState } from "react";

import Container from "@mui/material/Container";
import FormControl from "@mui/material/FormControl";
import FormControlLabel from "@mui/material/FormControlLabel";
import InputLabel from "@mui/material/InputLabel";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Slider from "@mui/material/Slider";
import Stack from "@mui/material/Stack";
import Switch from "@mui/material/Switch";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import StopCaplet from "../StopCaplet";

import type { BusStopType, VolumeMapType } from "../../types";

export default function BusVolume({ route }: { route: BusStopType[] }) {
    const [period, setPeriod] = useState("202609");
    const [day, setDay] = useState(false);
    const [hour, setHour] = useState(new Date().getHours());
    const [weekday, setWeekday] = useState([0, 6].includes(new Date().getDay()) ? false : true);
    const [loading, setLoading] = useState(false);
    const [volume, setVolume] = useState<Record<string, VolumeMapType> | null>(null);

    useEffect(() => {
        if (loading) return;
        if (volume?.[period]) return;

        async function fetchVolume() {
            setLoading(true);
            const params = new URLSearchParams({ Period: period });
            route.forEach(origin => params.append("Origin", origin.BusStopCode));
            route.forEach(destination => params.append("Destination", destination.BusStopCode));
            const response = await fetch(`/api/od-volume?${params}`);
            const data = await response.json();
            setVolume(prev => ({ ...(prev ?? {}), [period]: data }));
            setLoading(false);
        }

        fetchVolume();
    }, [period, route, volume, loading]);

    return (
        <Container sx={{ maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {loading ? "Loading" : (
                <>
                    <Stack direction="row" spacing={2} sx={{ justifyContent: "center", flexShrink: 0 }}>
                        <FormControl size="small">
                            <InputLabel>Period</InputLabel>
                            <Select value={period} label="Period" onChange={e => setPeriod(e.target.value)}>
                                <MenuItem value="202603">Mar 2026</MenuItem>
                                <MenuItem value="202606">Jun 2026</MenuItem>
                                <MenuItem value="202609">Sep 2026</MenuItem>
                            </Select>
                        </FormControl>
                        <FormControlLabel
                            control={<Switch checked={weekday} onChange={e => setWeekday(e.target.checked)} />}
                            label={weekday ? "Weekday" : "Weekend"}
                        />
                        <FormControlLabel
                            control={<Switch checked={day} onChange={e => setDay(e.target.checked)} />}
                            label={day ? "By Day" : "By Hour"}
                        />
                    </Stack>
                    {!day && (
                        <Stack direction="row" spacing={2} sx={{ p: 2, flexShrink: 0 }}>
                            <Typography id="hour-slider" sx={{ whiteSpace: "nowrap" }}>
                                {`${hour.toString().padStart(2, "0")}:00 – ${hour.toString().padStart(2, "0")}:59`}
                            </Typography>
                            <Slider
                                aria-labelledby="hour-slider"
                                value={hour}
                                max={23}
                                marks
                                valueLabelDisplay="auto"
                                onChange={(_, value) => setHour(value as number)}
                            />
                        </Stack>
                    )}
                    <TableContainer
                        component={Paper}
                        tabIndex={0}
                        role="region"
                        aria-label="Origin-Destination Volumes"
                        sx={{ flex: 1, minHeight: 0, overflow: "auto" }}
                    >
                        <Table>
                            <TableBody>
                                <TableRow>
                                    <TableCell
                                        align="center"
                                        sx={{ backgroundColor: "background.paper", left: 0, position: "sticky", top: 0, zIndex: 4 }}
                                    >
                                        ↱
                                    </TableCell>
                                    {route.map(destination => (
                                        <TableCell
                                            align="center"
                                            key={destination.StopSequence}
                                            sx={{
                                                backgroundColor: "background.paper", position: "sticky", top: 0, verticalAlign: "bottom", zIndex: 2,
                                            }}
                                        >
                                            <StopCaplet code={destination.BusStopCode} />
                                        </TableCell>
                                    ))}
                                </TableRow>
                                {volume?.[period] && route.map((origin, i) => (
                                    <TableRow key={origin.StopSequence}>
                                        <TableCell
                                            align="right"
                                            sx={{ backgroundColor: "background.paper", position: "sticky", whiteSpace: "nowrap", left: 0, zIndex: 1 }}
                                        >
                                            <Typography variant="caption" sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em" }}>
                                                {origin.BusStopName}<StopCaplet code={origin.BusStopCode} />
                                            </Typography>
                                        </TableCell>
                                        {route.map((destination, j) => {
                                            const trip = volume?.[period]?.[origin.BusStopCode]?.[destination.BusStopCode];
                                            const commuters = i < j
                                                ? trip
                                                    ? day
                                                        ? (trip[weekday ? "wd" : "we"] ?? []).reduce((acc, val) => acc + val, 0)
                                                        : (trip[weekday ? "wd" : "we"] ?? [])[hour] ?? 0
                                                    : 0
                                                : null;
                                            return (
                                                <TableCell align="right" key={destination.StopSequence}>
                                                    <Typography variant="body2" sx={{
                                                        color: (commuters === null || commuters === 0)
                                                            ? "text.disabled"
                                                            : commuters <= 100
                                                                ? "info.main"
                                                                : commuters <= 400
                                                                    ? "success.main"
                                                                    : commuters <= 1600
                                                                        ? "warning.main"
                                                                        : "error.main"
                                                    }}>
                                                        {commuters === null ? "-" : commuters}
                                                    </Typography>
                                                </TableCell>
                                            );
                                        })}
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </>
            )}
        </Container>
    );
}
