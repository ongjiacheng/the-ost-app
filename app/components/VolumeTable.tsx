import type { ReactNode } from "react";

import Box from "@mui/material/Box";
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
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import { getVolumeCount, getVolumeScale } from "../lib/volume";

import type { Theme } from "@mui/material/styles";
import type { VolumeStateType } from "../hooks/useVolumeData";
import type { VolumeModeType } from "../types";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
type Row = { key: string | number; id: string | number; code: string; name: string; caplet: ReactNode };

export default function VolumeTable({
    mode, origins, dests = origins, directed, self, scale: custom, controls, state,
}: {
    mode: VolumeModeType; origins: Row[]; dests?: Row[]; directed?: boolean; self?: boolean; scale?: number;
    controls?: ReactNode; state: VolumeStateType;
}) {
    const {
        periods, period, setPeriod, day, setDay, hour, setHour, weekday, setWeekday,
        estimated, setEstimated, canEstimate, loading, days, data, selected, setSelected, flow, setFlow,
    } = state;
    const scale = custom ?? getVolumeScale(mode, day);
    const pick = (id: string | number, next: "from" | "to") => {
        if (selected === id && flow === next) setSelected(null);
        else { setSelected(id); setFlow(next); }
    };
    const cell = { width: "3.5rem", minWidth: "3.5rem", maxWidth: "4.5rem", px: 1, boxSizing: "border-box" as const };
    const tint = (on: boolean) => (theme: Theme) => ({
        backgroundColor: "background.paper",
        ...(on && { backgroundImage: `linear-gradient(${theme.palette.action.selected}, ${theme.palette.action.selected})` }),
    });
    const rows = data ? origins.map((origin, i) => dests.map((dest, j) => (directed ? i <= j : self || origin.code !== dest.code)
        ? getVolumeCount(data[origin.code]?.[dest.code]?.[weekday ? 0 : 1], { day, hour, days })
        : null)) : [];
    const rsums = rows.map(list => list.reduce<number>((sum, val) => sum + (val ?? 0), 0));
    const csums = dests.map((_, j) => rows.reduce((sum, list) => sum + (list[j] ?? 0), 0));
    const grand = rsums.reduce((sum, val) => sum + val, 0);

    return (
        <Container sx={{ maxHeight: "80vh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {loading ? "Loading" : !periods.length ? "No passenger volume data available." : (
                <>
                    <Stack
                        direction="row" spacing={2}
                        sx={{ justifyContent: "center", flexWrap: "wrap", rowGap: 1, mb: day ? 1 : 0, flexShrink: 0 }}
                    >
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
                        {canEstimate && (
                            <FormControlLabel
                                control={<Switch checked={estimated} onChange={e => setEstimated(e.target.checked)} />}
                                label={estimated ? "Estimated" : "Raw"}
                            />
                        )}
                    </Stack>
                    {!day && (
                        <Stack direction="row" spacing={2} sx={{ px: 2, pt: 0.5, pb: 0, alignItems: "center", flexShrink: 0 }}>
                            <Typography id="hour-slider" sx={{ whiteSpace: "nowrap" }}>
                                {`${hour.toString().padStart(2, "0")}:00 – ${hour.toString().padStart(2, "0")}:59`}
                            </Typography>
                            <Slider
                                aria-labelledby="hour-slider" value={hour} max={23} marks valueLabelDisplay="auto"
                                onChange={(_, value) => setHour(value as number)}
                            />
                        </Stack>
                    )}
                    <TableContainer
                        component={Paper} tabIndex={0} role="region" aria-label="Origin-Destination Volumes"
                        sx={{ flex: 1, minHeight: 0, overflow: "auto" }}
                    >
                        <Table sx={mode === "train" ? { overflow: "visible" } : undefined}>
                            <TableHead sx={{ position: "sticky", top: 0, zIndex: 3, backgroundColor: "background.paper" }}>
                                <TableRow>
                                    <TableCell
                                        align={mode === "train" ? "left" : "center"}
                                        sx={{ backgroundColor: "background.paper", left: 0, position: "sticky", verticalAlign: "bottom", zIndex: 1 }}
                                    >
                                        ↱
                                    </TableCell>
                                    {dests.map(dest => (
                                        <TableCell
                                            align="center" key={dest.key} onClick={() => pick(dest.id, "to")}
                                            sx={{
                                                ...cell,
                                                backgroundColor: selected === dest.id && flow === "to" ? "action.selected" : undefined,
                                                cursor: "pointer", verticalAlign: "bottom", overflow: "visible",
                                                ...(mode === "train" && { height: "8.5rem" }),
                                            }}
                                        >
                                            {mode === "train" ? (
                                                <Box sx={{ position: "relative", width: "1.5rem", height: "1.5rem", mx: "auto" }}>
                                                    <Typography
                                                        variant="caption"
                                                        sx={{
                                                            position: "absolute", bottom: 0, right: "50%", zIndex: 2, display: "inline-flex",
                                                            alignItems: "center", gap: "0.5em", whiteSpace: "nowrap",
                                                            transform: "rotate(30deg)", transformOrigin: "100% 100%",
                                                        }}
                                                    >
                                                        {dest.name}{dest.caplet}
                                                    </Typography>
                                                </Box>
                                            ) : dest.caplet}
                                        </TableCell>
                                    ))}
                                    <TableCell
                                        align="right"
                                        sx={{
                                            backgroundColor: "background.paper", borderLeft: 1, borderColor: "divider",
                                            position: "sticky", right: 0, verticalAlign: "bottom", zIndex: 4,
                                        }}
                                    >
                                        <Typography variant="caption" sx={{ fontWeight: 700 }}>Total</Typography>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {data && origins.map((origin, i) => (
                                    <TableRow key={origin.key}>
                                        <TableCell
                                            align="right" onClick={() => pick(origin.id, "from")}
                                            sx={[
                                                tint(selected === origin.id && flow === "from"),
                                                { cursor: "pointer", position: "sticky", whiteSpace: "nowrap", left: 0, zIndex: 1 },
                                            ]}
                                        >
                                            <Typography variant="caption" sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em" }}>
                                                {origin.name}{origin.caplet}
                                            </Typography>
                                        </TableCell>
                                        {dests.map((dest, j) => {
                                            const commuters = rows[i][j];
                                            const active = (selected === origin.id && flow === "from") || (selected === dest.id && flow === "to");
                                            return (
                                                <TableCell
                                                    align="right" key={dest.key}
                                                    sx={{ ...cell, ...(active && { backgroundColor: "action.hover" }) }}
                                                >
                                                    <Typography variant="body2" sx={{
                                                        fontVariantNumeric: "tabular-nums",
                                                        color: (commuters === null || commuters === 0) ? "text.disabled"
                                                            : commuters <= 2 * scale ? "info.main"
                                                                : commuters <= 10 * scale ? "success.main"
                                                                    : commuters <= 50 * scale ? "warning.main" : "error.main",
                                                    }}>
                                                        {commuters === null ? "-" : commuters}
                                                    </Typography>
                                                </TableCell>
                                            );
                                        })}
                                        <TableCell
                                            align="right"
                                            sx={[
                                                tint(selected === origin.id && flow === "from"),
                                                { borderLeft: 1, borderColor: "divider", position: "sticky", right: 0, zIndex: 1 },
                                            ]}
                                        >
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: rsums[i] ? "text.primary" : "text.disabled" }}>
                                                {rsums[i]}
                                            </Typography>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {data && (
                                    <TableRow>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                backgroundColor: "background.paper", borderTop: 1, borderColor: "divider",
                                                bottom: 0, left: 0, position: "sticky", zIndex: 4,
                                            }}
                                        >
                                            <Typography variant="caption" sx={{ fontWeight: 700 }}>Total</Typography>
                                        </TableCell>
                                        {dests.map((dest, j) => (
                                            <TableCell
                                                align="right" key={dest.key}
                                                sx={[
                                                    tint(selected === dest.id && flow === "to"),
                                                    { ...cell, borderTop: 1, borderColor: "divider", bottom: 0, position: "sticky", zIndex: 2 },
                                                ]}
                                            >
                                                <Typography
                                                    variant="body2"
                                                    sx={{
                                                        fontWeight: 600, fontVariantNumeric: "tabular-nums",
                                                        color: csums[j] ? "text.primary" : "text.disabled",
                                                    }}
                                                >
                                                    {csums[j]}
                                                </Typography>
                                            </TableCell>
                                        ))}
                                        <TableCell
                                            align="right"
                                            sx={{
                                                backgroundColor: "background.paper", borderLeft: 1, borderTop: 1, borderColor: "divider",
                                                bottom: 0, position: "sticky", right: 0, zIndex: 4,
                                            }}
                                        >
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: grand ? "text.primary" : "text.disabled" }}>
                                                {grand}
                                            </Typography>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </>
            )}
        </Container>
    );
}
