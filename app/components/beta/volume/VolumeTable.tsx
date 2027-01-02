import { PageLink as RouterLink } from "../layout/PageLink";
import type { ReactNode } from "react";
import { Box, Container, Link, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { getVolumeCount, getVolumeScale, getVolumeTier } from "../../../lib/volume/counts";
import VolumeControls, { VolumeStatus } from "./VolumeControls";
import type { VolumeState } from "../../../hooks/beta/useVolumeData";
import type { Flow, Mode } from "../../../lib/transport";

type Row = { key: string | number; id: string | number; code: string; name: string; to: string; caplet: ReactNode };

export default function VolumeTable({
    mode, origins, dests = origins, directed, self, scale: custom, controls, state,
}: {
    mode: Mode; origins: Row[]; dests?: Row[]; directed?: boolean; self?: boolean; scale?: number;
    controls?: ReactNode; state: VolumeState;
}) {
    const { periods, day, filter, loading, failed, data, selected, setSelected, flow, setFlow } = state;
    const scale = custom ?? getVolumeScale(mode, day);
    const pick = (id: string | number, next: Flow) => {
        if (selected === id && flow === next) setSelected(null);
        else { setSelected(id); setFlow(next); }
    };
    const cell = { width: "3.5rem", minWidth: "3.5rem", maxWidth: "4.5rem", px: 1, boxSizing: "border-box" as const };
    const tint = (on: boolean) => (theme: Theme) => ({
        backgroundColor: "background.paper",
        ...(on && { backgroundImage: `linear-gradient(${theme.palette.action.selected}, ${theme.palette.action.selected})` }),
    });
    const rows = data ? origins.map((origin, i) => dests.map((dest, j) => (directed ? i <= j : self || origin.code !== dest.code)
        ? getVolumeCount(data[origin.code]?.[dest.code]?.[filter.weekday ? 0 : 1], filter)
        : null)) : [];
    const rsums = rows.map(list => list.reduce<number>((sum, val) => sum + (val ?? 0), 0));
    const csums = dests.map((_, j) => rows.reduce((sum, list) => sum + (list[j] ?? 0), 0));
    const grand = rsums.reduce((sum, val) => sum + val, 0);

    return (
        <Container sx={{ maxHeight: "80dvh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {failed || loading || !periods.length ? <VolumeStatus state={state} /> : (
                <>
                    <VolumeControls state={state} controls={controls} />
                    <TableContainer
                        component={Paper} tabIndex={0} role="region" aria-label="Origin-destination volumes"
                        sx={{ flex: 1, minHeight: 0, overflow: "auto" }}
                    >
                        <Table sx={mode === "train" ? { overflow: "visible" } : undefined}>
                            <TableHead sx={{ position: "sticky", top: 0, zIndex: 3, backgroundColor: "background.paper" }}>
                                <TableRow sx={mode === "train" ? { height: "6.5rem" } : undefined}>
                                    <TableCell
                                        align={mode === "train" ? "left" : "center"}
                                        sx={{ backgroundColor: "background.paper", left: 0, position: "sticky", verticalAlign: "bottom", zIndex: 1 }}
                                    >
                                        ↱
                                    </TableCell>
                                    {dests.map(dest => (
                                        <TableCell
                                            align="center" key={dest.key}
                                            sx={{
                                                ...cell,
                                                backgroundColor: selected === dest.id && flow === "to" ? "action.selected" : undefined,
                                                verticalAlign: "bottom", overflow: "visible",
                                            }}
                                        >
                                            {mode === "train" ? (
                                                <Box sx={{ position: "relative", width: "1.5rem", height: "1.5rem", mx: "auto" }}>
                                                    <Link
                                                        component={RouterLink} to={dest.to} underline="hover"
                                                        sx={{
                                                            position: "absolute", bottom: 0, right: "50%", zIndex: 2, display: "inline-flex",
                                                            alignItems: "center", gap: "0.5em", whiteSpace: "nowrap", typography: "caption",
                                                            transform: "rotate(30deg)", transformOrigin: "100% 100%",
                                                        }}
                                                    >
                                                        {dest.name}{dest.caplet}
                                                    </Link>
                                                </Box>
                                            ) : <Link component={RouterLink} to={dest.to} underline="none">{dest.caplet}</Link>}
                                        </TableCell>
                                    ))}
                                    <TableCell
                                        align="right"
                                        sx={{
                                            backgroundColor: "background.paper", borderLeft: 1, borderColor: "divider",
                                            position: "sticky", right: 0, verticalAlign: "bottom", zIndex: 4,
                                        }}
                                    >
                                        <Typography variant="caption" sx={{ fontWeight: 700 }}>Total</Typography>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {data && origins.map((origin, i) => (
                                    <TableRow key={origin.key}>
                                        <TableCell
                                            align="right"
                                            sx={[
                                                tint(selected === origin.id && flow === "from"),
                                                { position: "sticky", whiteSpace: "nowrap", left: 0, zIndex: 1 },
                                            ]}
                                        >
                                            <Link
                                                component={RouterLink} to={origin.to} underline="hover"
                                                sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em", typography: "caption" }}
                                            >
                                                {origin.name}{origin.caplet}
                                            </Link>
                                        </TableCell>
                                        {dests.map((dest, j) => {
                                            const commuters = rows[i][j];
                                            const active = (selected === origin.id && flow === "from") || (selected === dest.id && flow === "to");
                                            return (
                                                <TableCell
                                                    align="right" key={dest.key}
                                                    sx={{ ...cell, ...(active && { backgroundColor: "action.hover" }) }}
                                                >
                                                    <Typography variant="body2" sx={{
                                                        fontVariantNumeric: "tabular-nums", color: getVolumeTier(commuters, scale),
                                                    }}>
                                                        {commuters === null ? "-" : commuters}
                                                    </Typography>
                                                </TableCell>
                                            );
                                        })}
                                        <TableCell
                                            align="right" onClick={() => pick(origin.id, "from")}
                                            sx={[
                                                tint(selected === origin.id && flow === "from"),
                                                { cursor: "pointer", borderLeft: 1, borderColor: "divider", position: "sticky", right: 0, zIndex: 1 },
                                            ]}
                                        >
                                            <Typography variant="body2" sx={{ fontWeight: 600, color: rsums[i] ? "text.primary" : "text.disabled" }}>
                                                {rsums[i]}
                                            </Typography>
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {data && (
                                    <TableRow>
                                        <TableCell
                                            align="right"
                                            sx={{
                                                backgroundColor: "background.paper", borderTop: 1, borderColor: "divider",
                                                bottom: 0, left: 0, position: "sticky", zIndex: 4,
                                            }}
                                        >
                                            <Typography variant="caption" sx={{ fontWeight: 700 }}>Total</Typography>
                                        </TableCell>
                                        {dests.map((dest, j) => (
                                            <TableCell
                                                align="right" key={dest.key} onClick={() => pick(dest.id, "to")}
                                                sx={[
                                                    tint(selected === dest.id && flow === "to"),
                                                    {
                                                        ...cell, cursor: "pointer", borderTop: 1, borderColor: "divider",
                                                        bottom: 0, position: "sticky", zIndex: 2,
                                                    },
                                                ]}
                                            >
                                                <Typography
                                                    variant="body2"
                                                    sx={{
                                                        fontWeight: 600, fontVariantNumeric: "tabular-nums",
                                                        color: csums[j] ? "text.primary" : "text.disabled",
                                                    }}
                                                >
                                                    {csums[j]}
                                                </Typography>
                                            </TableCell>
                                        ))}
                                        <TableCell
                                            align="right"
                                            sx={{
                                                backgroundColor: "background.paper", borderLeft: 1, borderTop: 1, borderColor: "divider",
                                                bottom: 0, position: "sticky", right: 0, zIndex: 4,
                                            }}
                                        >
                                            <Typography variant="body2" sx={{ fontWeight: 700, color: grand ? "text.primary" : "text.disabled" }}>
                                                {grand}
                                            </Typography>
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </TableContainer>
                </>
            )}
        </Container>
    );
}
