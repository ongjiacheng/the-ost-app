import type { ReactNode } from "react";
import { Button, FormControl, FormControlLabel, InputLabel, MenuItem, Select, Slider, Stack, Switch, Typography } from "@mui/material";
import type { VolumeState } from "../../../hooks/beta/useVolumeData";

const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function VolumeStatus({ state }: { state: VolumeState }) {
    if (state.failed) return (
        <Typography role="alert">Could not load passenger volume. <Button onClick={state.retry}>Retry</Button></Typography>
    );
    return state.loading ? "Loading" : "No passenger volume data available.";
}

export default function VolumeControls({ state, controls }: { state: VolumeState; controls?: ReactNode }) {
    const { periods, period, setPeriod, day, setDay, hour, setHour, weekday, setWeekday, estimated, setEstimated, canEstimate } = state;
    return (
        <>
            <Stack
                direction="row" spacing={2}
                sx={{ justifyContent: "center", alignItems: "center", flexWrap: "wrap", rowGap: 1, px: 1, pt: 1, mb: day ? 1 : 0, flexShrink: 0 }}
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
                    label={day ? "By day" : "By hour"}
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
        </>
    );
}
