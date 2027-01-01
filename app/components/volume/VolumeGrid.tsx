import { useMemo } from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import { getVolumeScale, getVolumeTier } from "../../lib/volume/counts";
import Toggle from "../Toggle";
import NodeLink from "../node/NodeLink";
import VolumeControls, { VolumeStatus } from "./VolumeControls";
import type { VolumeState } from "../../hooks/useVolumeData";
import type { Mode } from "../../lib/transport";
import type { NodeVolume } from "../../lib/volume/types";

const hours = Array.from({ length: 24 }, (_, h) => h);

export default function VolumeGrid({
    mode, volume, state, focus, onFocus,
}: {
    mode: Mode;
    volume: NodeVolume | null;
    state: VolumeState;
    focus: string | null;
    onFocus: (code: string | null) => void;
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
                        onClick={e => e.stopPropagation()} sx={{ flexWrap: "nowrap", maxWidth: "100%", minWidth: 0 }}
                        label={<Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{row.name}</Box>}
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
            <VolumeControls
                state={state}
                controls={
                    <Toggle
                        ariaLabel="Flow direction" value={flow} onChange={next => { setFlow(next); onFocus(null); }}
                        options={[{ value: "from", label: "From" }, { value: "to", label: "To" }]}
                        sx={{ "&& .MuiToggleButton-root": { py: 0.25, px: 1 } }}
                    />
                }
            />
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
            <Box sx={{ flex: 1, minHeight: { xs: 340, md: 0 } }}>
                <DataGrid
                    rows={peers} columns={cols} hideFooterSelectedRowCount hideFooter={peers.length <= 100}
                    rowSelectionModel={selection} onRowClick={p => onFocus(focus === String(p.id) ? null : String(p.id))}
                    localeText={{ noRowsLabel: "No trips recorded for this time." }}
                    sx={{ "& .MuiDataGrid-row": { cursor: "pointer" } }}
                />
            </Box>
        </Stack>
    );
}
