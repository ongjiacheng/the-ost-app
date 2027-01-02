import { Box, ButtonBase, TableCell, Typography } from "@mui/material";
import { formatClock, formatTime } from "../../../lib/time";
import { getTrainStatus } from "../../../lib/train/timings";

type Props = {
    arrival: number;
    departure: number;
    time: number;
    terminating?: boolean;
    delay?: number;
    badge?: string | false;
    mode?: "live" | "active" | "clock";
    onClick?: () => void;
};

export default function StationTiming({ arrival, departure, time, terminating, delay, badge, mode = "live", onClick }: Props) {
    const { passed, depart, target, seconds } = getTrainStatus(arrival, departure, time, terminating);
    const clock = mode !== "live", active = mode === "live" || (mode === "active" && !passed), later = Boolean(clock && seconds > 5999);
    const late = delay && delay >= 60 ? Math.round(delay / 60) : 0;
    const top = active
        ? [depart ? "Departs" : seconds <= 0 ? "Arrives" : "", clock && !later ? formatTime(target) : ""].filter(Boolean).join(" ")
        : "";
    const bottom = !active || later ? formatTime(target)
        : badge && ((seconds - 1) % 4 + 4) % 4 >= 2 ? badge : seconds <= 0 ? "Now" : formatClock(seconds, true);
    const inner = (
        <>
            {top && <Typography component="div" variant="caption">{top}</Typography>}
            <Box sx={{ minWidth: onClick ? "4rem" : undefined, textAlign: "center" }}>{bottom}</Box>
            {late > 0 && <Typography component="div" variant="caption" sx={{ color: "warning.main" }}>+{late} min</Typography>}
        </>
    );
    return (
        <TableCell
            align="center"
            sx={[
                { fontFamily: "monospace", whiteSpace: "nowrap", ...(onClick && { p: 0.5 }) },
                active ? theme => ({
                    color: depart ? "secondary.main" : "primary.dark",
                    ...theme.applyStyles("dark", { color: depart ? "secondary.light" : "primary.light" }),
                }) : { color: passed ? "text.secondary" : "text.primary" },
            ]}
        >
            {onClick ? (
                <ButtonBase
                    onClick={onClick} aria-label={[top, bottom, "Show train journey"].filter(Boolean).join(". ")}
                    sx={{
                        display: "block", width: "100%", borderRadius: 1, px: 0.5, py: 0.25,
                        color: "inherit", font: "inherit", "&:hover": { bgcolor: "action.hover" },
                    }}
                >
                    {inner}
                </ButtonBase>
            ) : inner}
        </TableCell>
    );
}
