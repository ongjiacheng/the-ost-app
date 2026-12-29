import { useEffect, useState, type ReactNode } from "react";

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

import type { VolumeMapType, VolumeModeType } from "../types";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Row = { key: string | number; code: string; name: string; caplet: ReactNode };

export default function VolumeTable({
    mode, origins, dests = origins, directed,
}: {
    mode: VolumeModeType; origins: Row[]; dests?: Row[]; directed?: boolean;
}) {
    const [periods, setPeriods] = useState<string[]>([]);
    const [period, setPeriod] = useState("");
    const [day, setDay] = useState(false);
    const [hour, setHour] = useState(new Date().getHours());
    const [weekday, setWeekday] = useState(![0, 6].includes(new Date().getDay()));
    const [ready, setReady] = useState(false);
    const [volume, setVolume] = useState<Record<string, VolumeMapType>>({});
    const loading = !ready || Boolean(period && !volume[period]);

    useEffect(() => {
        if (period && volume[period]) return;
        const controller = new AbortController();
        const params = new URLSearchParams({ Mode: mode, ...(period ? { Period: period } : {}) });
        origins.forEach(row => params.append("Origin", row.code));
        dests.forEach(row => params.append("Destination", row.code));
        fetch(`/api/od-volume?${params}`, { signal: controller.signal })
            .then(response => response.json() as Promise<{ periods: string[]; period: string; data: VolumeMapType }>)
            .then(({ periods: list, period: current, data }) => {
                setPeriods(list);
                if (current) {
                    setPeriod(current);
                    setVolume(prev => ({ ...prev, [current]: data }));
                }
            })
            .catch(error => {
                if (error?.name === "AbortError") return;
                console.error(error);
                if (period) setVolume(prev => ({ ...prev, [period]: {} }));
            })
            .finally(() => { if (!controller.signal.aborted) setReady(true); });
        return () => controller.abort();
    }, [dests, mode, origins, period, volume]);

    return (
        <Container sx={{ maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {loading ? "Loading" : !periods.length ? "No passenger volume data available." : (
                <>
                    <Stack direction="row" spacing={2} sx={{ justifyContent: "center", flexShrink: 0 }}>
                        <FormControl size="small">
                            <InputLabel>Period</InputLabel>
                            <Select value={period} label="Period" onChange={e => setPeriod(e.target.value)}>
                                {periods.map(item => (
                                    <MenuItem key={item} value={item}>{`${months[Number(item.slice(4)) - 1]} ${item.slice(0, 4)}`}</MenuItem>
                                ))}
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
                                    {dests.map(dest => (
                                        <TableCell
                                            align="center"
                                            key={dest.key}
                                            sx={{ backgroundColor: "background.paper", position: "sticky", top: 0, verticalAlign: "bottom", zIndex: 2 }}
                                        >
                                            {dest.caplet}
                                        </TableCell>
                                    ))}
                                </TableRow>
                                {volume[period] && origins.map((origin, i) => (
                                    <TableRow key={origin.key}>
                                        <TableCell
                                            align="right"
                                            sx={{ backgroundColor: "background.paper", position: "sticky", whiteSpace: "nowrap", left: 0, zIndex: 1 }}
                                        >
                                            <Typography variant="caption" sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em" }}>
                                                {origin.name}{origin.caplet}
                                            </Typography>
                                        </TableCell>
                                        {dests.map((dest, j) => {
                                            const counts = volume[period]?.[origin.code]?.[dest.code]?.[weekday ? 0 : 1];
                                            const commuters = (directed ? i <= j : i !== j)
                                                ? counts?.length
                                                    ? day
                                                        ? counts.slice(1).reduce((acc, val) => acc + val, 0)
                                                        : (hour >= counts[0] ? counts[hour - counts[0] + 1] ?? 0 : 0)
                                                    : 0
                                                : null;
                                            return (
                                                <TableCell align="right" key={dest.key}>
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
