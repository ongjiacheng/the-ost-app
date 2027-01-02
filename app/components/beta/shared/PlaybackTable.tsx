import type { ReactNode } from "react";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";
import { Box, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import { usePlaybackScroll } from "../../../hooks/beta/useUI";
import type { PlaybackStatus } from "../../../lib/video";

type Props<T> = {
    calls: T[]; statuses: PlaybackStatus[]; target?: number; header?: ReactNode;
    children: (call: T, index: number, status: PlaybackStatus, active: boolean) => ReactNode;
};

export default function PlaybackTable<T>({ calls, statuses, target, header, children }: Props<T>) {
    const { container, index } = usePlaybackScroll(calls, statuses, target);
    return (
        <TableContainer
            component={Paper} ref={container} tabIndex={0} role="region"
            sx={{ maxHeight: "80dvh", scrollBehavior: "smooth", bgcolor: "action.hover" }}
        >
            <Table stickyHeader sx={{ "& .MuiTableCell-root": { px: { xs: 0.5, sm: 0.75 }, fontSize: { xs: "0.8125rem", sm: "0.875rem" } } }}>
                {header && <TableHead><TableRow><TableCell sx={{ px: { xs: 0.25, sm: 0.75 } }} />{header}</TableRow></TableHead>}
                <TableBody>
                    {calls.map((call, i) => children(call, i, statuses[i] ?? "later", i === index))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80dvh" }} />
        </TableContainer>
    );
}

export function PlaybackRow({ active, status, play, children, selected, onSelect }: {
    active: boolean; status: PlaybackStatus; play?: () => void; children: ReactNode; selected?: boolean; onSelect?: () => void;
}) {
    const color = status === "current" ? "secondary" : status === "next" ? "primary" : undefined;
    return (
        <TableRow
            data-active={active || undefined} selected={selected}
            onClick={onSelect ? event => {
                if (!(event.target as Element).closest("a,button,input,label")) onSelect();
            } : undefined}
            sx={theme => ({
                cursor: onSelect ? "pointer" : undefined,
                ...(color && { backgroundColor: `${color}.light`, ...theme.applyStyles("dark", { backgroundColor: `${color}.dark` }) }),
            })}
        >
            <TableCell align="left" sx={{ whiteSpace: "nowrap", px: { xs: 0.25, sm: 0.75 } }}>
                <IconButton aria-label="Play video" size="small" onClick={play} disabled={!play} sx={{ p: { xs: 0.25, sm: 0.5 } }}>
                    <PlayCircleIcon />
                </IconButton>
            </TableCell>
            {children}
        </TableRow>
    );
}
