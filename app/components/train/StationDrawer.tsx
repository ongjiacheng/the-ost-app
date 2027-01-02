import { Fragment, useEffect, useMemo, useRef } from "react";
import CloseIcon from "@mui/icons-material/Close";
import { Box, Drawer, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { slugifyStation } from "../../lib/format";
import { collectTrainLegs, getTrainStation, getTrainStatus, trainGraph, type TrainPattern } from "../../lib/train";
import { formatTime } from "../../lib/time";
import { CapletText, PlatformCaplet, StationCaplet } from "../shared/Caplet";
import NodeLink from "../shared/NodeLink";
import StationTiming from "./StationTiming";

type Props = {
    selected: { code: string; trip: number; run: number; departure: number } | null;
    trips: TrainPattern[];
    time: number;
    onClose: () => void;
};

export default function StationDrawer({ selected, trips, time, onClose }: Props) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = useMemo(
        () => selected ? collectTrainLegs(trips, selected.trip, selected.run, selected.code, selected.departure) : undefined,
        [selected, trips]
    );
    useEffect(() => {
        if (!selected) return;
        const frame = requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" }));
        return () => cancelAnimationFrame(frame);
    }, [selected]);
    const heading = (pattern: Pick<TrainPattern, "lineCode" | "name" | "stops">) => {
        if (/\b(?:[A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/.test(pattern.name)) return pattern.name;
        const end = pattern.stops.at(-1)?.[0];
        if (end && trainGraph.get(end)?.name.toLowerCase() === pattern.name.trim().toLowerCase()) return `${end} ${pattern.name}`;
        const code = getTrainStation(slugifyStation(pattern.name))?.flatMap(row => row.code.split(" ")).find(id => id.startsWith(pattern.lineCode));
        return code ? `${code} ${pattern.name}` : pattern.name;
    };
    const active = data?.legs.reduce<{ key: string; index: number } | undefined>((found, leg) => {
        if (found) return found;
        const index = leg.stops.findIndex(({ arrival, departure }, i) => !getTrainStatus(
            arrival, departure, time, leg.stops.length === leg.pattern.stops.length && i === leg.stops.length - 1
        ).passed);
        return index >= 0 ? { key: leg.key, index } : undefined;
    }, undefined);
    return (
        <Drawer
            anchor="bottom" open={Boolean(data)} onClose={onClose}
            slotProps={{ paper: { sx: { maxHeight: "75dvh", borderRadius: "0.75rem 0.75rem 0 0" } } }}
        >
            {data && (
                <>
                    <Stack
                        direction="row"
                        sx={{ position: "relative", alignItems: "center", justifyContent: "center", px: 6, py: 1,
                            borderBottom: 1, borderColor: "divider" }}
                    >
                        <Typography
                            component="div" variant="subtitle1"
                            sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center",
                                columnGap: 1, fontWeight: 700 }}
                        >
                            {Number.isFinite(data.visit[1]) && `${data.visit[1]} to `}
                            <CapletText text={heading(data.pattern)} />
                        </Typography>
                        <IconButton size="small" aria-label="Close" onClick={onClose} sx={{ position: "absolute", right: "1rem" }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                    <Box sx={{ overflow: "auto" }}>
                        <Table stickyHeader aria-label="Trip timings">
                            <TableHead>
                                <TableRow>
                                    <TableCell align="center">Platform</TableCell>
                                    <TableCell>Station</TableCell>
                                    <TableCell align="center">Time</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {data.legs.map(leg => (
                                    <Fragment key={leg.key}>
                                        {data.legs.length > 1 && (
                                            <TableRow sx={{ bgcolor: "action.hover" }}>
                                                <TableCell align="center" sx={{ py: 0.5, fontWeight: 700 }}>To</TableCell>
                                                <TableCell sx={{ py: 0.5, fontWeight: 700 }}>
                                                    <Box
                                                        component="span"
                                                        sx={{
                                                            display: "inline-flex", flexWrap: "wrap", alignItems: "center",
                                                            columnGap: "0.5em", rowGap: "0.25em",
                                                        }}
                                                    >
                                                        <CapletText text={heading(leg.pattern)} />
                                                    </Box>
                                                </TableCell>
                                                <TableCell
                                                    align="center"
                                                    sx={{ py: 0.5, fontFamily: "monospace", whiteSpace: "nowrap", color: "text.secondary" }}
                                                >
                                                    <Typography variant="caption" sx={{ fontFamily: "inherit" }}>
                                                        {formatTime(leg.start)}–{formatTime(leg.end)}
                                                    </Typography>
                                                </TableCell>
                                            </TableRow>
                                        )}
                                        {leg.stops.map(({ stop, arrival, departure, platform }, i) => {
                                            const last = leg.stops.length === leg.pattern.stops.length && i === leg.stops.length - 1;
                                            const { passed } = getTrainStatus(arrival, departure, time, last);
                                            const name = trainGraph.get(stop)?.name;
                                            return (
                                                <TableRow
                                                    key={`${leg.key}-${stop}-${i}`} ref={i === leg.focus ? anchor : undefined}
                                                    sx={{ opacity: passed ? 0.5 : 1 }}
                                                >
                                                    <TableCell align="center"><PlatformCaplet code={stop} platform={platform} /></TableCell>
                                                    <TableCell>
                                                        {name
                                                            ? <NodeLink code={stop} name={name} onClick={onClose} />
                                                            : <StationCaplet code={stop} />}
                                                    </TableCell>
                                                    <StationTiming
                                                        arrival={arrival} departure={departure} time={time} terminating={last}
                                                        mode={active?.key === leg.key && active.index === i ? "active" : "clock"}
                                                    />
                                                </TableRow>
                                            );
                                        })}
                                    </Fragment>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                </>
            )}
        </Drawer>
    );
}
