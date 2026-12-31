import { useMemo } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Link from "@mui/material/Link";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";

import { slugifyStation } from "../lib/format";
import StationCaplet from "./StationCaplet";

export type ConnectionRow = { name: string; code?: string; services: string[][]; };

export type ConnectionGridProps = { heading: string; ariaLabel: string; rows: ConnectionRow[]; serviceHref: (service: string) => string; };

export default function ConnectionGrid({ heading, ariaLabel, rows, serviceHref }: ConnectionGridProps) {
    const cols = useMemo<GridColDef<ConnectionRow>[]>(() => [
        {
            field: "name", headerName: heading, flex: 1, minWidth: 160,
            getApplyQuickFilterFn: value => {
                const needle = String(value).trim().toLowerCase();
                return (_, row) => `${row.code ?? ""} ${row.name}`.toLowerCase().includes(needle);
            },
            renderCell: ({ row }) => row.code ? (
                <Link
                    component={RouterLink} to={`/station/${slugifyStation(row.name)}`} underline="hover"
                    sx={{ display: "inline-flex", alignItems: "center", gap: "0.5em", py: 0.75, flexWrap: "wrap" }}
                >
                    <StationCaplet code={row.code} />
                    {row.name}
                </Link>
            ) : <Box component="span" sx={{ py: 0.75 }}>{row.name}</Box>,
        },
        {
            field: "services", headerName: "Bus Services", flex: 1, minWidth: 140, sortable: false,
            valueGetter: (_, row) => row.services.flat().join(" "),
            renderCell: ({ row }) => (
                <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1.5, rowGap: 0.25, py: 0.75 }}>
                    {row.services.map(group => (
                        <Box component="span" key={group[0]} sx={{ whiteSpace: "nowrap" }}>
                            {group.map((service, i) => (
                                <Link key={service} component={RouterLink} to={serviceHref(service)} underline="hover">
                                    {i ? service.replace(/^\d+/, "/") : service}
                                </Link>
                            ))}
                        </Box>
                    ))}
                </Box>
            ),
        },
    ], [heading, serviceHref]);

    return (
        <Box component="section" sx={{ flex: 1, minHeight: { xs: 320, md: 0 } }}>
            <DataGrid
                aria-label={ariaLabel}
                rows={rows}
                columns={cols}
                getRowId={row => row.name}
                getRowHeight={() => "auto"}
                density="compact"
                disableColumnMenu
                disableColumnSelector
                disableDensitySelector
                disableRowSelectionOnClick
                showToolbar
                slotProps={{ toolbar: { csvOptions: { disableToolbarButton: true }, printOptions: { disableToolbarButton: true } } }}
                initialState={{ pagination: { paginationModel: { pageSize: 100 } } }}
                pageSizeOptions={[25, 50, 100]}
                hideFooter={rows.length <= 100}
                localeText={{ noRowsLabel: "—" }}
                sx={{
                    border: 0,
                    "&&": {
                        "--DataGrid-t-color-background-base": "transparent",
                        "--DataGrid-t-header-background-base": "transparent",
                    },
                    "& .MuiDataGrid-container--top [role=row]": { bgcolor: "background.paper", backgroundImage: "var(--Paper-overlay)" },
                    "& .MuiDataGrid-cell": { display: "flex", alignItems: "center" },
                }}
            />
        </Box>
    );
}
