import { useEffect, useRef, type ReactNode } from "react";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";
import { Box, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import type { PlaybackStatus } from "../../lib/video";

type Props<T> = {
    calls: T[]; statuses: PlaybackStatus[]; target?: number; header: ReactNode;
    children: (call: T, index: number, status: PlaybackStatus, active: boolean) => ReactNode;
};

export default function PlaybackTable<T>({ calls, statuses, target, header, children }: Props<T>) {
    const container = useRef<HTMLDivElement>(null);
    const playing = statuses.findIndex(status => status === "current" || status === "next");
    const index = playing < 0 ? target : playing;

    useEffect(() => {
        if (!container.current) return;
        const row = container.current.querySelector("tr[data-active]");
        container.current.scrollTop = row
            ? container.current.scrollTop + row.getBoundingClientRect().top - container.current.getBoundingClientRect().top : 0;
    }, [index, calls]);

    return (
        <TableContainer
            component={Paper} ref={container} tabIndex={0} role="region"
            sx={{ maxHeight: "80dvh", scrollBehavior: "smooth", bgcolor: "action.hover" }}
        >
            <Table>
                <TableHead><TableRow><TableCell />{header}</TableRow></TableHead>
                <TableBody>
                    {calls.map((call, i) => children(call, i, statuses[i] ?? "later", i === index))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80dvh" }} />
        </TableContainer>
    );
}

export function PlaybackRow({ active, status, play, children }: {
    active: boolean; status: PlaybackStatus; play: () => void; children: ReactNode;
}) {
    const color = status === "current" ? "secondary" : status === "next" ? "primary" : undefined;
    return (
        <TableRow data-active={active || undefined} sx={theme => color ? {
            backgroundColor: `${color}.light`, ...theme.applyStyles("dark", { backgroundColor: `${color}.dark` }),
        } : {}}>
            <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                <IconButton aria-label="Play video" size="small" onClick={play}><PlayCircleIcon /></IconButton>
            </TableCell>
            {children}
        </TableRow>
    );
}
