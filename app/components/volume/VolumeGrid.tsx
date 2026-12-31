import { useMemo } from "react";

import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import { useTheme } from "@mui/material/styles";
import { ChartsReferenceLine } from "@mui/x-charts/ChartsReferenceLine";
import { LineChart } from "@mui/x-charts/LineChart";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";

import StationCaplet from "../StationCaplet";
import StopCaplet from "../StopCaplet";
import Toggle from "../Toggle";
import VolumeControls from "./VolumeControls";
import { slugifyStation } from "../../lib/format";
import { getVolumeScale, type NodeVolumeDataType } from "../../lib/volume";

import type { VolumeStateType } from "../../hooks/useVolumeData";
import type { VolumeModeType } from "../../types";

const hours = Array.from({ length: 24 }, (_, h) => h);

export default function VolumeGrid({
    mode, volume, state, focus, onFocus,
}: {
    mode: VolumeModeType;
    volume: NodeVolumeDataType | null;
    state: VolumeStateType;
    focus: string | null;
    onFocus: (code: string | null) => void;
}) {
    const { palette } = useTheme();
    const { periods, day, setDay, hour, setHour, loading, flow, setFlow } = state;
    const scale = getVolumeScale(mode, day);
    const cols = useMemo<GridColDef<NodeVolumeDataType["nodes"][number]>[]>(() => [
        {
            field: "name", headerName: flow === "from" ? "Destination" : "Origin", flex: 1, minWidth: 160,
            getApplyQuickFilterFn: value => {
                const needle = String(value).trim().toLowerCase();
                return (_, row) => `${row.codes ?? row.code} ${row.name}`.toLowerCase().includes(needle);
            },
            renderCell: ({ row }) => (
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", height: "100%", overflow: "hidden" }}>
                    <Box onClick={e => e.stopPropagation()} sx={{ display: "inline-flex", flexShrink: 0 }}>
                        {mode === "bus"
                            ? <StopCaplet code={row.code} to={`/stop/${encodeURIComponent(row.code)}`} />
                            : <StationCaplet code={row.codes ?? row.code} to={`/station/${encodeURIComponent(slugifyStation(row.name))}`} />}
                    </Box>
                    <Box component="span" sx={{ overflow: "hidden", textOverflow: "ellipsis" }}>{row.name}</Box>
                </Stack>
            ),
        },
        {
            field: "value", headerName: "Volume", type: "number", width: 92,
            renderCell: ({ value }) => {
                const count = Number(value ?? 0);
                const color = count <= 2 * scale ? "info.main"
                    : count <= 10 * scale ? "success.main"
                        : count <= 50 * scale ? "warning.main" : "error.main";
                return <Box component="span" sx={{ fontVariantNumeric: "tabular-nums", fontWeight: 500, color }}>{count.toLocaleString()}</Box>;
            },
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

    if (loading) return <Box sx={{ p: 2, textAlign: "center" }}>Loading</Box>;
    if (!periods.length) return <Box sx={{ p: 2, textAlign: "center" }}>No passenger volume data available.</Box>;
    const [board, alight] = volume?.hourly ?? [Array<number>(24).fill(0), Array<number>(24).fill(0)];
    const peers = volume?.nodes.slice(1) ?? [];
    const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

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
                    height={110}
                    margin={{ top: 4, right: 12, bottom: 16, left: 4 }}
                    grid={{ horizontal: true }}
                    xAxis={[{
                        data: hours, scaleType: "point",
                        valueFormatter: (value: number) => `${String(value).padStart(2, "0")}:00`,
                    }]}
                    yAxis={[{ width: 42 }]}
                    series={[
                        { data: board, label: `Board (${sum(board).toLocaleString()}/d)`, color: palette.primary.main, area: true, showMark: false },
                        { data: alight, label: `Alight (${sum(alight).toLocaleString()}/d)`, color: palette.secondary.main, area: true, showMark: false },
                    ]}
                    onAxisClick={(_, item) => { if (item?.dataIndex !== undefined) { setDay(false); setHour(item.dataIndex); } }}
                    sx={{ "& .MuiAreaElement-root": { fillOpacity: 0.16 }, cursor: "pointer" }}
                >
                    {!day && <ChartsReferenceLine x={hour} lineStyle={{ stroke: palette.text.secondary, strokeDasharray: "4 2" }} />}
                </LineChart>
            </Box>
            <Box sx={{ flex: 1, minHeight: { xs: 340, md: 0 } }}>
                <DataGrid
                    rows={peers}
                    columns={cols}
                    density="compact"
                    disableColumnMenu
                    disableColumnSelector
                    disableDensitySelector
                    hideFooterSelectedRowCount
                    showToolbar
                    slotProps={{ toolbar: { csvOptions: { disableToolbarButton: true }, printOptions: { disableToolbarButton: true } } }}
                    rowSelectionModel={selection}
                    onRowClick={params => onFocus(focus === String(params.id) ? null : String(params.id))}
                    initialState={{ pagination: { paginationModel: { pageSize: 100 } } }}
                    pageSizeOptions={[25, 50, 100]}
                    hideFooter={peers.length <= 100}
                    localeText={{ noRowsLabel: "No trips recorded for this time." }}
                    sx={{
                        border: 0,
                        "&&": {
                            "--DataGrid-t-color-background-base": "transparent",
                            "--DataGrid-t-header-background-base": "transparent",
                        },
                        "& .MuiDataGrid-container--top [role=row]": { bgcolor: "background.paper", backgroundImage: "var(--Paper-overlay)" },
                        "& .MuiDataGrid-toolbar": { minHeight: 40, py: 0.25 },
                        "& .MuiDataGrid-row": { cursor: "pointer" },
                    }}
                />
            </Box>
        </Stack>
    );
}
