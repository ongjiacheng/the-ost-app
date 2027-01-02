import { useMemo } from "react";
import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import { formatSearchDistance } from "../../../lib/beta/search";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";
import ExitCaplet from "../caplet/ExitCaplet";
import BusServices from "../bus/BusServices";
import NodeLink from "./NodeLink";
import type { NodeKind } from "../../../lib/transport";

type ConnectionRow = {
    name: string; code?: string; exits?: string[]; services: string[][]; distance?: number; video?: string;
};

export type ConnectionProps = {
    walking?: boolean;
    heading: string;
    ariaLabel: string;
    rows: ConnectionRow[];
    serviceHref: (service: string, row: ConnectionRow) => string;
    kind?: NodeKind;
};

export default function NodeConnections({ heading, ariaLabel, rows, serviceHref, kind = "station", walking }: ConnectionProps) {
    const stops = kind === "stop";
    const cols = useMemo<GridColDef<ConnectionRow>[]>(() => [
        {
            field: "name", headerName: heading, flex: 1, minWidth: stops ? 165 : 160,
            getApplyQuickFilterFn: value => {
                const needle = String(value).trim().toLowerCase();
                return (_, row) => `${row.code ?? ""} ${row.name}`.toLowerCase().includes(needle);
            },
            renderCell: ({ row }) => row.code ? (
                <NodeLink kind={kind} code={row.code} name={row.name} sx={{ py: 0.75, display: stops ? "flex" : "inline-flex" }} />
            ) : <Box component="span" sx={{ py: 0.75 }}>{row.name}</Box>,
        },
        ...(stops ? [{
            field: "exits", headerName: "Exit", width: 80, sortable: false,
            valueGetter: (_: unknown, row: ConnectionRow) => row.exits?.join(" ") ?? "",
            renderCell: ({ row }: { row: ConnectionRow }) => <Box sx={{ py: 0.75 }}><ExitCaplet exit={row.exits ?? []} /></Box>,
        }] : []),
        ...(walking ? [
            {
                field: "distance", headerName: "Distance", type: "number" as const, width: 100,
                valueFormatter: (value?: number) => value === undefined ? "—" : formatSearchDistance(value),
            },
            {
                field: "video", headerName: "Video", width: 120, sortable: false,
                renderCell: ({ row }: { row: ConnectionRow }) => row.video ? (
                    <Link href={`https://www.youtube.com/watch?v=${encodeURIComponent(row.video)}`} underline="hover">Watch</Link>
                ) : "—",
            },
        ] : [{
            field: "services", headerName: "Bus Services", flex: 1, minWidth: 140, sortable: false,
            valueGetter: (_: unknown, row: ConnectionRow) => row.services.flat().join(" "),
            renderCell: ({ row }: { row: ConnectionRow }) => (
                <Box sx={{ py: 0.75 }}><BusServices services={row.services.flat()} href={code => serviceHref(code, row)} /></Box>
            ),
        }]),
    ], [heading, kind, serviceHref, stops, walking]);

    return (
        <Box component="section" sx={{ flex: 1, minHeight: { xs: 320, md: 0 }, display: "flex", flexDirection: "column" }}>
            <DataGrid
                aria-label={ariaLabel} rows={rows} columns={cols} getRowId={row => stops ? (row.code ?? row.name) : row.name}
                getRowHeight={() => "auto"} disableRowSelectionOnClick hideFooter={rows.length <= 100}
                localeText={{ noRowsLabel: walking ? "No nearby stations with location data." : "No destinations available." }}
                sx={{ "& .MuiDataGrid-cell": { display: "flex", alignItems: "center" } }}
            />
        </Box>
    );
}
