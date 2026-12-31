import { useMemo } from "react";
import { Link as RouterLink } from "react-router";

import Box from "@mui/material/Box";
import Chip from "@mui/material/Chip";
import Link from "@mui/material/Link";
import Stack from "@mui/material/Stack";
import { DataGrid, type GridColDef } from "@mui/x-data-grid";

import StopCaplet from "../StopCaplet";

type StopRow = { code: string; name: string; exits: string[]; services: string[][] };

export type StationStopsProps = { stops: StopRow[] };

export default function StationStops({ stops }: StationStopsProps) {
    const cols = useMemo<GridColDef<StopRow>[]>(() => [
        {
            field: "name", headerName: "Bus Stop", flex: 1, minWidth: 165,
            getApplyQuickFilterFn: value => {
                const needle = String(value).trim().toLowerCase();
                return (_, row) => `${row.code} ${row.name}`.toLowerCase().includes(needle);
            },
            renderCell: ({ row }) => (
                <Link component={RouterLink} to={`/stop/${row.code}`} underline="hover" sx={{ py: 0.75, display: "block" }}>
                    <Stack component="span" direction="row" sx={{ gap: 0.5 }}><StopCaplet code={row.code} /></Stack>
                    {row.name}
                </Link>
            ),
        },
        {
            field: "exits", headerName: "Exit", width: 80, sortable: false,
            valueGetter: (_, row) => row.exits.join(" "),
            renderCell: ({ row }) => (
                <Stack direction="row" sx={{ flexWrap: "wrap", gap: "0.25em", py: 0.75 }}>
                    {row.exits.flatMap(exit => exit.split("/")).map(exit => (
                        <Chip
                            key={exit} size="small" label={exit}
                            sx={{
                                fontSize: "1em", width: "1.75em", height: "1.75em", borderRadius: "0.25em",
                                "& .MuiChip-label": { px: 0 }, bgcolor: "#F8D45E", color: "#222",
                            }}
                        />
                    ))}
                </Stack>
            ),
        },
        {
            field: "services", headerName: "Bus Services", flex: 1, minWidth: 140, sortable: false,
            valueGetter: (_, row) => row.services.flat().join(" "),
            renderCell: ({ row }) => (
                <Box sx={{ display: "flex", flexWrap: "wrap", columnGap: 1.5, rowGap: 0.25, py: 0.75 }}>
                    {row.services.map(group => (
                        <Box component="span" key={group[0]} sx={{ whiteSpace: "nowrap" }}>
                            {group.map((service, i) => (
                                <Link key={service} component={RouterLink} to={`/bus/${service}?stop=${row.code}`} underline="hover">
                                    {i ? service.replace(/^\d+/, "/") : service}
                                </Link>
                            ))}
                        </Box>
                    ))}
                </Box>
            ),
        },
    ], []);

    if (!stops.length) return <Box sx={{ p: 2, textAlign: "center" }}>Bus Stops Unavailable</Box>;
    return (
        <Box component="section" sx={{ flex: 1, minHeight: { xs: 320, md: 0 } }}>
            <DataGrid
                aria-label="Nearby bus stops"
                rows={stops}
                columns={cols}
                getRowId={row => row.code}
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
                hideFooter={stops.length <= 100}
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
