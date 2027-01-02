import { Box, ButtonBase, TableCell, Typography } from "@mui/material";
import { formatClock, formatTime } from "../../../lib/time";
import { getTrainStatus } from "../../../lib/train/timings";

type Props = {
    arrival: number;
    departure: number;
    time: number;
    terminating?: boolean;
    badge?: string | false;
    clock?: boolean;
    countdown?: boolean;
    onClick?: () => void;
};

export default function StationTiming({ arrival, departure, time, terminating, badge, clock, countdown = !clock, onClick }: Props) {
    const { passed, depart, target, seconds } = getTrainStatus(arrival, departure, time, terminating);
    const status = !countdown || passed ? "" : seconds <= 0 ? (depart ? "Departs" : "Arrives") : depart ? "At Platform" : "";
    const top = [badge, status || (clock && countdown && !passed && seconds <= 5999 ? formatTime(target) : "")].filter(Boolean).join(": ");
    const bottom = clock && !countdown ? formatTime(target)
        : passed ? clock ? formatTime(target) : "—"
            : seconds <= 0 ? "Now" : seconds > 5999 ? formatTime(target) : formatClock(seconds, true);
    const inner = (
        <>
            {top && <Typography component="div" variant="caption">{top}</Typography>}
            <Box sx={{ minWidth: onClick ? "3.5rem" : undefined, textAlign: "center" }}>{bottom}</Box>
        </>
    );
    return (
        <TableCell
            align="center"
            sx={{ fontFamily: "monospace", whiteSpace: "nowrap", color: passed ? "text.secondary" : "text.primary", ...(onClick && { p: 0.5 }) }}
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
