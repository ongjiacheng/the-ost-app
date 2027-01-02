import { Link as RouterLink } from "react-router";
import type { ReactNode } from "react";
import { Box, Container, Link, Paper, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from "@mui/material";
import type { Theme } from "@mui/material/styles";
import { getVolumeCount, getVolumeScale, getVolumeTier } from "../../lib/volume";
import VolumeControls from "./VolumeControls";
import { VolumeStatus } from "./VolumeControls";
import type { VolumeState } from "../../hooks/useVolumeData";
import type { Flow, Mode } from "../../lib/transport";

type Row = { id: string | number; code: string; name: string; to: string; caplet: ReactNode };

export default function VolumeTable({
    mode, state, origins, dests, self, scale: custom, controls,
}: {
    mode: Mode; state: VolumeState; origins: Row[]; dests: Row[]; self?: boolean; scale?: number; controls?: ReactNode;
}) {
    const { periods, day, filter, loading, failed, data, selected, setSelected, flow, setFlow } = state;
    const scale = custom ?? getVolumeScale(mode, day);
    const pick = (id: string | number, next: Flow) => {
        if (selected === id && flow === next) setSelected(null);
        else { setSelected(id); setFlow(next); }
    };
    const cell = { width: "4rem", minWidth: "4rem", maxWidth: "5rem", px: 1 };
    const tint = (on: boolean) => (theme: Theme) => ({
        bgcolor: "background.paper",
        ...(on && { backgroundImage: `linear-gradient(${theme.palette.action.selected}, ${theme.palette.action.selected})` }),
    });
    const rows = data ? origins.map((origin, i) => dests.map((dest, j) => (mode === "bus" ? i <= j : self || origin.code !== dest.code)
        ? getVolumeCount(data[origin.code]?.[dest.code]?.[filter.weekday ? 0 : 1], filter)
        : null)) : [];
    const rsums = rows.map(list => list.reduce<number>((sum, val) => sum + (val ?? 0), 0));
    const csums = dests.map((_, j) => rows.reduce((sum, list) => sum + (list[j] ?? 0), 0));
    const grand = rsums.reduce((sum, val) => sum + val, 0);

    return (
        <Container sx={{ maxHeight: "75dvh", display: "flex", flexDirection: "column", overflow: "hidden" }}>
            {failed || loading || !periods.length ? <VolumeStatus state={state} /> : (
                <>
                    <VolumeControls state={state}>{controls}</VolumeControls>
                    <TableContainer
                        component={Paper} tabIndex={0} role="region" aria-label="Origin-destination volumes"
                        sx={{ flex: 1, minHeight: 0, overflow: "auto" }}
                    >
                        <Table sx={mode === "train" ? { overflow: "visible" } : undefined}>
                            <TableHead sx={{ position: "sticky", top: 0, zIndex: 3, bgcolor: "background.paper" }}>
                                <TableRow sx={mode === "train" ? { height: "7rem" } : undefined}>
                                    <TableCell
                                        align={mode === "train" ? "left" : "center"}
                                        sx={{ bgcolor: "background.paper", left: 0, position: "sticky", verticalAlign: "bottom", zIndex: 1 }}
                                    >
                                        ↱
                                    </TableCell>
                                    {dests.map(dest => (
                                        <TableCell
                                            align="center" key={dest.id}
                                            sx={{
                                                ...cell,
                                                bgcolor: selected === dest.id && flow === "to" ? "action.selected" : undefined,
                                                verticalAlign: "bottom", overflow: "visible",
                                            }}
                                        >
                                            {mode === "train" ? (
                                                <Box sx={{ position: "relative", width: "1.5rem", height: "1.5rem", mx: "auto" }}>
                                                    <Link
                                                        component={RouterLink} to={dest.to}
                                                        sx={{
                                                            position: "absolute", bottom: 0, right: "50%", zIndex: 2, display: "inline-flex",
                                                            alignItems: "center", gap: 0.5, whiteSpace: "nowrap", typography: "caption",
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
                                            bgcolor: "background.paper", borderLeft: 1, borderColor: "divider",
                                            position: "sticky", right: 0, verticalAlign: "bottom", zIndex: 4,
                                        }}
                                    >
                                        <Typography variant="caption" sx={{ fontWeight: 700 }}>Total</Typography>
                                    </TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {data && origins.map((origin, i) => (
                                    <TableRow key={origin.id}>
                                        <TableCell
                                            align="right"
                                            sx={[
                                                tint(selected === origin.id && flow === "from"),
                                                { position: "sticky", whiteSpace: "nowrap", left: 0, zIndex: 1 },
                                            ]}
                                        >
                                            <Link
                                                component={RouterLink} to={origin.to}
                                                sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, typography: "caption" }}
                                            >
                                                {origin.name}{origin.caplet}
                                            </Link>
                                        </TableCell>
                                        {dests.map((dest, j) => {
                                            const commuters = rows[i][j];
                                            const active = (selected === origin.id && flow === "from") || (selected === dest.id && flow === "to");
                                            return (
                                                <TableCell
                                                    align="right" key={dest.id}
                                                    sx={{ ...cell, ...(active && { bgcolor: "action.hover" }) }}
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
                                            <Typography variant="body2" sx={{ fontWeight: 500, color: rsums[i] ? "text.primary" : "text.disabled" }}>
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
                                                bgcolor: "background.paper", borderTop: 1, borderColor: "divider",
                                                bottom: 0, left: 0, position: "sticky", zIndex: 4,
                                            }}
                                        >
                                            <Typography variant="caption" sx={{ fontWeight: 700 }}>Total</Typography>
                                        </TableCell>
                                        {dests.map((dest, j) => (
                                            <TableCell
                                                align="right" key={dest.id} onClick={() => pick(dest.id, "to")}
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
                                                        fontWeight: 500, fontVariantNumeric: "tabular-nums",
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
                                                bgcolor: "background.paper", borderLeft: 1, borderTop: 1, borderColor: "divider",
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
