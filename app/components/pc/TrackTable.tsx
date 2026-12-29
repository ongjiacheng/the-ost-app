import { useEffect, useRef } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import PlayCircleIcon from "@mui/icons-material/PlayCircle";

import stations from "../../assets/stations.json";
import { lineMap } from "../../constants";
import { slugifyStation } from "../../lib/format";
import StationCaplet from "../StationCaplet";

import type { PCTrackType, StatusType } from "../../types";

export type TrackTableProps = {
    labels: { time: number; entries: PCTrackType["labels"] }[];
    onPlay: (start: number) => void;
    statuses: StatusType[];
};

export default function TrackTable({ labels, onPlay, statuses }: TrackTableProps) {
    const container = useRef<HTMLDivElement>(null);
    const active = useRef<HTMLTableRowElement>(null);
    const index = statuses.findIndex(status => status === "current" || status === "next");

    useEffect(() => {
        if (!container.current) return;
        if (!active.current) {
            container.current.scrollTop = 0;
        } else {
            container.current.scrollTop += active.current.getBoundingClientRect().top - container.current.getBoundingClientRect().top;
        }
    }, [index, labels]);

    return (
        <TableContainer
            component={Paper}
            ref={container}
            tabIndex={0}
            role="region"
            sx={{ maxHeight: "80vh", scrollBehavior: "smooth", bgcolor: "action.hover" }}
        >
            <Table>
                <TableHead>
                    <TableRow>
                        <TableCell></TableCell>
                        <TableCell align="center">Time</TableCell>
                        <TableCell align="left">Connections</TableCell>
                    </TableRow>
                </TableHead>
                <TableBody>
                    {labels.map((row, i) => (
                        <TableRow
                            key={row.time}
                            ref={i === index ? active : undefined}
                            sx={theme => ({
                                backgroundColor: {
                                    current: "secondary.light",
                                    next: "primary.light",
                                    previous: undefined,
                                    later: undefined,
                                }[statuses[i] ?? "later"],
                                ...theme.applyStyles("dark", {
                                    backgroundColor: {
                                        current: "secondary.dark",
                                        next: "primary.dark",
                                        previous: undefined,
                                        later: undefined,
                                    }[statuses[i] ?? "later"],
                                }),
                            })}
                        >
                            <TableCell align="left" sx={{ whiteSpace: "nowrap" }}>
                                <IconButton aria-label="Play video" size="small" onClick={() =>onPlay(row.time)}><PlayCircleIcon /></IconButton>
                            </TableCell>
                            <TableCell align="center" sx={{ whiteSpace: "nowrap" }}>
                                {`${Math.floor(row.time / 60)}:${String(Math.floor(row.time) % 60).padStart(2, "0")}`}
                            </TableCell>
                            <TableCell align="left">
                                {row.entries.map(entry => ({
                                    ...entry,
                                    station: stations.flatMap(line => line.stations).find(station =>
                                        station.code.split(/\s+/).some(code => entry.text.split(/\W+/).includes(code))
                                    ),
                                })).map(entry => (
                                    <Box key={entry.text}>
                                        {entry.station ? (
                                            <Link component={RouterLink} to={`/station/${slugifyStation(entry.station.english)}`} underline="hover">
                                                {entry.text.split(/\b([A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g).map((text, j) =>
                                                    j % 2 && lineMap[text.slice(0, 2)] ? <StationCaplet key={j} code={text} /> : text
                                                )}
                                            </Link>
                                        ) : entry.link ? (
                                            <Link
                                                component={RouterLink}
                                                to={`/pc/${encodeURIComponent(entry.link.id)}`}
                                                state={{ time: entry.link.time, autoplay: true }}
                                                underline="hover"
                                            >
                                                {entry.text}
                                            </Link>
                                        ) : entry.text}
                                    </Box>
                                ))}
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            <Box aria-hidden="true" sx={{ height: "80vh" }} />
        </TableContainer>
    );
}
