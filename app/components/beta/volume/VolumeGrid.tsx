import { useMemo } from "react";
import CloseIcon from "@mui/icons-material/Close";
import { Box, IconButton, Stack } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { DataGrid, QuickFilter, QuickFilterClear, QuickFilterControl, type GridColDef, type GridSlotProps } from "@mui/x-data-grid";
import { getVolumeScale, getVolumeTier } from "../../../lib/volume/counts";
import Tabs from "../../Tabs";
import NodeLink from "../node/NodeLink";
import VolumeControls, { VolumeStatus } from "./VolumeControls";
import type { VolumeState } from "../../../hooks/useVolumeData";
import type { Flow, Mode } from "../../../lib/transport";
import type { NodeVolume } from "../../../lib/volume/types";

declare module "@mui/x-data-grid" {
    interface ToolbarPropsOverrides {
        volume?: { flow: Flow; change: (flow: Flow) => void };
    }
}

function VolumeToolbar({ volume }: GridSlotProps["toolbar"]) {
    if (!volume) return null;
    const label = volume.flow === "from" ? "Search destinations" : "Search origins";
    return (
        <Box sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 1, p: 1, justifyContent: { xs: "center", md: "flex-start" } }}>
            <Tabs
                ariaLabel="Volume measured from or to this location" value={volume.flow} onChange={volume.change} sx={{ flexShrink: 0 }}
                options={[{ value: "from", label: "From" }, { value: "to", label: "To" }]}
            />
            <QuickFilter expanded style={{ flex: "1 1 140px", minWidth: 0 }}>
                <QuickFilterControl
                    aria-label={label} placeholder={label} size="small" style={{ width: "100%" }}
                    slotProps={{ input: { endAdornment: <QuickFilterClear render={
                        <IconButton size="small" aria-label="Clear search"><CloseIcon fontSize="small" /></IconButton>
                    } /> } }}
                />
            </QuickFilter>
        </Box>
    );
}

const hours = Array.from({ length: 24 }, (_, h) => h);

export default function VolumeGrid({ mode, volume, state, focus, onFocus }: {
    mode: Mode; volume: NodeVolume | null; state: VolumeState; focus: string | null; onFocus: (code: string | null) => void;
}) {
    const theme = useTheme(), { periods, day, setDay, hour, setHour, loading, failed, flow, setFlow } = state;
    const scale = getVolumeScale(mode, day);
    const cols = useMemo<GridColDef<NodeVolume["nodes"][number]>[]>(() => [
        {
            field: "name", headerName: flow === "from" ? "Destination" : "Origin", flex: 1, minWidth: 160,
            getApplyQuickFilterFn: value => (_, row) =>
                `${row.codes ?? row.code} ${row.name}`.toLowerCase().includes(String(value).trim().toLowerCase()),
            renderCell: ({ row }) => (
                <Box sx={{ display: "flex", alignItems: "center", height: "100%", overflow: "hidden" }}>
                    <NodeLink
                        kind={mode === "bus" ? "stop" : "station"} code={row.codes ?? row.code} name={row.name}
                        onClick={e => e.stopPropagation()} truncate
                    />
                </Box>
            ),
        },
        {
            field: "value", headerName: "Volume", type: "number", width: 92,
            renderCell: ({ value }) => (
                <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 500, color: getVolumeTier(Number(value ?? 0), scale) }}>
                    {Number(value ?? 0).toLocaleString()}
                </Box>
            ),
        },
        {
            field: "share", headerName: "Share", type: "number", width: 76,
            valueFormatter: (value?: number) => {
                const pct = (value ?? 0) * 100;
                return pct > 0 && pct < 1 ? "<1%" : `${Math.round(pct)}%`;
            },
        },
    ], [flow, mode, scale]);
    const selection = useMemo(() => ({ type: "include" as const, ids: new Set(focus ? [focus] : []) }), [focus]);

    if (failed || loading || !periods.length) return <Box sx={{ p: 2, textAlign: "center" }}><VolumeStatus state={state} /></Box>;
    const [board, alight] = volume?.hourly ?? [Array<number>(24).fill(0), Array<number>(24).fill(0)];
    const peers = volume?.nodes.slice(1) ?? [], sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

    return (
        <Stack sx={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
            <VolumeControls state={state} />
            <Box sx={{ px: 1, flexShrink: 0 }}>
                <LineChart
                    height={110} margin={{ top: 4, right: 12, bottom: 16, left: 4 }} grid={{ horizontal: true }} yAxis={[{ width: 42 }]}
                    xAxis={[{ data: hours, scaleType: "point", valueFormatter: (v: number) => `${String(v).padStart(2, "0")}:00` }]}
                    series={[
                        {
                            data: board, label: `Board (${sum(board).toLocaleString()}/day)`,
                            color: theme.palette.primary.main, area: true, showMark: false,
                        },
                        {
                            data: alight, label: `Alight (${sum(alight).toLocaleString()}/day)`,
                            color: theme.palette.secondary.main, area: true, showMark: false,
                        },
                    ]}
                    onAxisClick={(_, item) => { if (item?.dataIndex !== undefined) { setDay(false); setHour(item.dataIndex); } }}
                    sx={{ "& .MuiAreaElement-root": { fillOpacity: 0.16 }, cursor: "pointer" }}
                >
                    {!day && (
                        <ChartsReferenceLine x={hour} lineStyle={{ stroke: (theme.vars ?? theme).palette.text.secondary, strokeDasharray: "4 2" }} />
                    )}
                </LineChart>
            </Box>
            <Stack sx={{ flex: 1, minHeight: { xs: 340, md: 0 } }}>
                <DataGrid
                    slots={{ toolbar: VolumeToolbar }} slotProps={{ toolbar: { volume: {
                        flow, change: next => { setFlow(next); onFocus(null); },
                    } } }}
                    rows={peers} columns={cols} hideFooterSelectedRowCount hideFooter={peers.length <= 100}
                    rowSelectionModel={selection} onRowClick={p => onFocus(focus === String(p.id) ? null : String(p.id))}
                    localeText={{
                        noRowsLabel: "No trips recorded for this time.",
                        toolbarQuickFilterPlaceholder: flow === "from" ? "Search destinations" : "Search origins",
                    }}
                    sx={{ flex: 1, minHeight: 0, "& .MuiDataGrid-row": { cursor: "pointer" } }}
                />
            </Stack>
        </Stack>
    );
}
