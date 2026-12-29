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

import { getPeriodDays } from "../lib/time";

import type { VolumeMapType, VolumeModeType } from "../types";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

type Row = { key: string | number; code: string; name: string; caplet: ReactNode };

export default function VolumeTable({
    mode, origins, dests = origins, directed, controls,
}: {
    mode: VolumeModeType; origins: Row[]; dests?: Row[]; directed?: boolean; controls?: ReactNode;
}) {
    const [periods, setPeriods] = useState<string[]>([]);
    const [period, setPeriod] = useState("");
    const [day, setDay] = useState(false);
    const [hour, setHour] = useState(new Date().getHours());
    const [weekday, setWeekday] = useState(![0, 6].includes(new Date().getDay()));
    const [ready, setReady] = useState(false);
    const [volume, setVolume] = useState<Record<string, VolumeMapType>>({});
    const suffix = dests.map(row => row.code).join(",");
    const key = period ? `${period}|${suffix}` : "";
    const loading = !ready || Boolean(key && !volume[key]);
    const days = period ? getPeriodDays(period)[weekday ? 0 : 1] : 1;
    const scale = (mode === "train" ? 10 : 1) * (day ? 10 : 1);

    useEffect(() => {
        if (key && volume[key]) return;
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
                    setVolume(prev => ({ ...prev, [`${current}|${suffix}`]: data }));
                }
            })
            .catch(error => {
                if (error?.name === "AbortError") return;
                console.error(error);
                if (key) setVolume(prev => ({ ...prev, [key]: {} }));
            })
            .finally(() => { if (!controller.signal.aborted) setReady(true); });
        return () => controller.abort();
    }, [dests, key, mode, origins, period, suffix, volume]);

    return (
        <Container sx={{ maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {loading ? "Loading" : !periods.length ? "No passenger volume data available." : (
                <>
                    <Stack direction="row" spacing={2} sx={{ justifyContent: "center", flexWrap: "wrap", rowGap: 1, flexShrink: 0 }}>
                        <FormControl size="small">
                            <InputLabel>Period</InputLabel>
                            <Select value={period} label="Period" onChange={e => setPeriod(e.target.value)}>
                                {periods.map(item => (
                                    <MenuItem key={item} value={item}>{`${months[Number(item.slice(4)) - 1]} ${item.slice(0, 4)}`}</MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        {controls}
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
                                            <Stack sx={{ alignItems: "center", gap: 0.5 }}>
                                                <Typography variant="caption" sx={{ writingMode: "vertical-rl", whiteSpace: "nowrap", lineHeight: 1.1 }}>
                                                    {dest.name}
                                                </Typography>
                                                {dest.caplet}
                                            </Stack>
                                        </TableCell>
                                    ))}
                                </TableRow>
                                {volume[key] && origins.map((origin, i) => (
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
                                            const counts = volume[key]?.[origin.code]?.[dest.code]?.[weekday ? 0 : 1];
                                            const commuters = (directed ? i <= j : origin.code !== dest.code)
                                                ? Math.round((counts?.length
                                                    ? day
                                                        ? counts.slice(1).reduce((acc, val) => acc + val, 0)
                                                        : (hour >= counts[0] ? counts[hour - counts[0] + 1] ?? 0 : 0)
                                                    : 0) / days)
                                                : null;
                                            return (
                                                <TableCell align="right" key={dest.key}>
                                                    <Typography variant="body2" sx={{
                                                        color: (commuters === null || commuters === 0)
                                                            ? "text.disabled"
                                                            : commuters <= 2 * scale
                                                                ? "info.main"
                                                                : commuters <= 10 * scale
                                                                    ? "success.main"
                                                                    : commuters <= 50 * scale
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
