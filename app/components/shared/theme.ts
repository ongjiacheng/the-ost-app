import { createTheme, responsiveFontSizes } from "@mui/material/styles";
import type {} from "@mui/x-data-grid/themeAugmentation";
import { common } from "../../lib/appearance";

const palette = {
    common,
    primary: { main: "#347e72", light: "#8bcbc3", dark: "#274c42" },
    secondary: { main: "#b64449", light: "#e6949d", dark: "#682f3a" },
};

export const theme = responsiveFontSizes(createTheme({
    cssVariables: { colorSchemeSelector: "data-mui-color-scheme" },
    colorSchemes: {
        light: { palette: { ...palette, text: { primary: common.black } } },
        dark: { palette: { ...palette, text: { primary: common.white } } },
    },
    components: {
        MuiButton: { styleOverrides: { root: { textTransform: "none" } } },
        MuiChip: {
            styleOverrides: {
                root: ({ theme }) => ({ borderRadius: theme.shape.borderRadius }),
                sizeMedium: ({ theme }) => ({ fontSize: theme.typography.body1.fontSize }),
            },
        },
        MuiBreadcrumbs: {
            styleOverrides: {
                ol: ({ theme }) => ({
                    flexWrap: "nowrap",
                    overflowX: "auto",
                    whiteSpace: "nowrap",
                    '& [aria-current="page"]': { fontWeight: 700 },
                    [theme.breakpoints.down("md")]: { width: "max-content", maxWidth: "100%", marginInline: "auto" },
                }),
            },
        },
        MuiFormControl: { defaultProps: { size: "small" } },
        MuiLink: {
            defaultProps: { underline: "hover" },
            styleOverrides: {
                root: ({ theme }) => [{ color: theme.palette.primary.dark }, theme.applyStyles("dark", { color: theme.palette.primary.light })],
            },
        },
        MuiContainer: {
            defaultProps: { disableGutters: true, maxWidth: false },
            styleOverrides: { root: { paddingTop: 8, paddingBottom: 8, textAlign: "center" } },
        },
        MuiDataGrid: {
            defaultProps: {
                density: "compact", disableColumnMenu: true, disableColumnFilter: true, disableColumnSelector: true,
                disableDensitySelector: true, showToolbar: true, pageSizeOptions: [25, 50, 100],
                initialState: { pagination: { paginationModel: { pageSize: 100 } } },
                slotProps: { toolbar: { csvOptions: { disableToolbarButton: true }, printOptions: { disableToolbarButton: true } } },
            },
            styleOverrides: {
                root: {
                    border: 0,
                    "&&": { "--DataGrid-t-color-background-base": "transparent", "--DataGrid-t-header-background-base": "transparent" },
                    "& .MuiDataGrid-container--top [role=row]": {
                        backgroundColor: "var(--mui-palette-background-paper)", backgroundImage: "var(--Paper-overlay)",
                    },
                    "& .MuiDataGrid-toolbarDivider": { display: "none" },
                    "& .MuiDataGrid-toolbarQuickFilter": { flex: 1 },
                    "& .MuiDataGrid-toolbarQuickFilterTrigger": { display: "none" },
                    "& .MuiDataGrid-toolbarQuickFilterControl": { width: "100%", opacity: 1 },
                },
            },
        },
        MuiTab: { styleOverrides: { root: { textTransform: "none" } } },
        MuiTable: { defaultProps: { size: "small" } },
        MuiTableCell: {
            styleOverrides: {
                root: { paddingTop: 6, paddingBottom: 6, paddingLeft: 6, paddingRight: 6, whiteSpace: "pre-wrap" },
                stickyHeader: { backgroundColor: "var(--mui-palette-background-paper)", backgroundImage: "var(--Paper-overlay)" },
            },
        },
        MuiTypography: {
            styleOverrides: {
                root: ({ theme }) => ({
                    "&:is(h1)": { fontWeight: 700 },
                    [theme.breakpoints.down("md")]: { "&:is(h1,h2,h3,h4,h5,h6)": { textAlign: "center" } },
                }),
                h1: { fontWeight: 700 }, h2: { fontWeight: 700 }, h3: { fontWeight: 700 },
                h4: { fontWeight: 700 }, h5: { fontWeight: 700 }, h6: { fontWeight: 700 },
            },
        },
    },
    typography: { fontFamily: '"Inter", sans-serif' },
}));
