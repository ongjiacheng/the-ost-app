import { Fragment, useEffect, useMemo, useRef } from "react";
import CloseIcon from "@mui/icons-material/Close";
import { Box, Drawer, IconButton, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { formatTime } from "../../lib/time";
import { trainGraph } from "../../lib/train/catalog";
import { collectTrainLegs } from "../../lib/train/runs";
import { getTrainStatus } from "../../lib/train/timings";
import CapletText from "../caplet/CapletText";
import PlatformCaplet from "../caplet/PlatformCaplet";
import StationCaplet from "../caplet/StationCaplet";
import NodeLink from "../node/NodeLink";
import StationTiming from "./StationTiming";
import type { TrainPattern } from "../../lib/train/types";

type Props = {
    selected: { code: string; trip: number; run: number; departure: number } | null;
    trips: TrainPattern[];
    time: number;
    onClose: () => void;
};

export default function StationDrawer({ selected, trips, time, onClose }: Props) {
    const anchor = useRef<HTMLTableRowElement>(null);
    const data = useMemo(
        () => (selected ? collectTrainLegs(trips, selected.trip, selected.run, selected.code, selected.departure) : undefined),
        [selected, trips]
    );
    useEffect(() => { if (selected) requestAnimationFrame(() => anchor.current?.scrollIntoView({ block: "center" })); }, [selected]);
    return (
        <Drawer
            anchor="bottom" open={Boolean(data)} onClose={onClose}
            slotProps={{ paper: { sx: { maxHeight: "70dvh", borderTopLeftRadius: 12, borderTopRightRadius: 12 } } }}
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
                                columnGap: 0.75, fontWeight: 700 }}
                        >
                            {Number.isFinite(data.visit[1]) && `${data.visit[1]} to`}
                            <CapletText text={data.pattern.name} />
                        </Typography>
                        <IconButton size="small" aria-label="Close" onClick={onClose} sx={{ position: "absolute", right: 16 }}>
                            <CloseIcon fontSize="small" />
                        </IconButton>
                    </Stack>
                    <Box sx={{ overflow: "auto" }}>
                        <Table
                            size="small" stickyHeader aria-label="Trip timings"
                            sx={{ "& .MuiTableCell-stickyHeader": { bgcolor: "background.paper", backgroundImage: "var(--Paper-overlay)" } }}
                        >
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
                                                        <CapletText text={leg.pattern.name} />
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
                                                        arrival={arrival} departure={departure} time={time} terminating={last} clock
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
