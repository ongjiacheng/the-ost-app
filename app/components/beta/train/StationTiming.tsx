import { Box, ButtonBase, TableCell, Typography } from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { formatClock, formatTime } from "../../../lib/time";
import { getTrainStatus } from "../../../lib/train/timings";

const tone = (depart: boolean) => (theme: Theme) => ({
    color: depart ? "secondary.main" : "primary.dark",
    ...theme.applyStyles("dark", { color: depart ? "secondary.light" : "primary.light" }),
});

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
    const active = !clock || (countdown && !passed), later = Boolean(clock && seconds > 5999);
    const top = active ? `${depart ? "Departs" : "Arrives"}${clock && !later ? ` ${formatTime(target)}` : ""}` : "";
    const bottom = !active || later ? formatTime(target)
        : badge && ((seconds - 1) % 4 + 4) % 4 >= 2 ? badge : seconds <= 0 ? "Now" : formatClock(seconds, true);
    const inner = (
        <>
            {top && <Typography component="div" variant="caption">{top}</Typography>}
            <Box sx={{ minWidth: onClick ? "3.5rem" : undefined, textAlign: "center" }}>{bottom}</Box>
        </>
    );
    return (
        <TableCell
            align="center"
            sx={[
                { fontFamily: "monospace", whiteSpace: "nowrap", ...(onClick && { p: 0.5 }) },
                active ? tone(depart) : { color: passed ? "text.secondary" : "text.primary" },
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
