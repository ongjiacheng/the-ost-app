import { useEffect, useRef, type ReactNode } from "react";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";
import { Box, IconButton, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow } from "@mui/material";
import type { PlaybackStatus } from "../../lib/transport";

type Props<T> = {
    calls: T[]; statuses: PlaybackStatus[]; header?: ReactNode; target?: number;
    children: (call: T, index: number, status: PlaybackStatus, active: boolean) => ReactNode;
};

export default function PlaybackTable<T>({ calls, statuses, header, target, children }: Props<T>) {
    const container = useRef<HTMLDivElement>(null), playing = statuses.findIndex(status => status === "current" || status === "next");
    const index = playing < 0 ? target : playing;
    useEffect(() => {
        if (!container.current) return;
        const row = container.current.querySelector("tr[data-active]");
        const head = container.current.querySelector("thead")?.getBoundingClientRect().height ?? 0;
        container.current.scrollTop = row
            ? container.current.scrollTop + row.getBoundingClientRect().top - container.current.getBoundingClientRect().top - head : 0;
    }, [index, calls]);
    return (
        <TableContainer
            component={Paper} ref={container} tabIndex={0} role="region"
            sx={{ maxHeight: "75dvh", scrollBehavior: "smooth", bgcolor: "action.hover" }}
        >
            <Table stickyHeader>
                {header && <TableHead><TableRow><TableCell />{header}</TableRow></TableHead>}
                <TableBody>
                    {calls.map((call, i) => children(call, i, statuses[i] ?? "later", i === index))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "75dvh" }} />
        </TableContainer>
    );
}

export function PlaybackRow({ active, status, selected, play, onSelect, children }: {
    active: boolean; status: PlaybackStatus; selected?: boolean; play?: () => void; onSelect?: () => void; children: ReactNode;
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
                ...(color && { bgcolor: `${color}.light`, ...theme.applyStyles("dark", { bgcolor: `${color}.dark` }) }),
            })}
        >
            <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                <IconButton aria-label="Play video" size="small" onClick={play} disabled={!play}>
                    <PlayCircleIcon />
                </IconButton>
            </TableCell>
            {children}
        </TableRow>
    );
}
