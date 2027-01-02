import { useId } from "react";
import { formatBrowseOption } from "../../../lib/beta/browse";
import type { ReactNode } from "react";
import { Box, FormControl, InputLabel, MenuItem, Select, Tab, Tabs, TextField } from "@mui/material";

type Props = {
    label: string; value: string; options: { value: string; label: string; count?: number }[];
    search: string; placeholder: string; disabled?: boolean; onSearch: (value: string) => void;
    onChange: (value: string) => void; children: ReactNode;
};

export default function BrowseCategories({ label, value, options, search, placeholder, disabled, onSearch, onChange, children }: Props) {
    const id = useId();
    return (
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "minmax(0,1fr)", md: "220px minmax(0,1fr)" }, gap: 2 }}>
            <Box component="nav" aria-label={label} sx={{ minWidth: 0 }}>
                <FormControl size="small" fullWidth disabled={disabled} sx={{ display: { md: "none" } }}>
                    <InputLabel id={`${id}-label`} shrink>{label}</InputLabel>
                    <Select
                        labelId={`${id}-label`} value={value} label={label} displayEmpty onChange={event => onChange(event.target.value)}
                    >
                        {options.map(item => <MenuItem key={item.value} value={item.value}>
                            {formatBrowseOption(item)}
                        </MenuItem>)}
                    </Select>
                </FormControl>
                <Tabs
                    orientation="vertical" value={value} onChange={(_, next: string) => onChange(next)} aria-label={label}
                    sx={{ display: { xs: "none", md: "flex" }, borderRight: 1, borderColor: "divider" }}
                >
                    {options.map((item, index) => <Tab
                        key={item.value} value={item.value} disabled={disabled} id={`${id}-${index}`} aria-controls={`${id}-results`}
                        label={formatBrowseOption(item)}
                        sx={{ alignItems: "flex-start", textAlign: "left", textTransform: "none", minHeight: 44, py: 1 }}
                    />)}
                </Tabs>
            </Box>
            <Box sx={{ minWidth: 0 }}>
                <TextField
                    label={placeholder} size="small" type="search" value={search} fullWidth
                    onChange={event => onSearch(event.target.value)} sx={{ mb: 2 }}
                />
                <Box id={`${id}-results`} role="tabpanel" aria-label={label} sx={{ minWidth: 0 }}>{children}</Box>
            </Box>
        </Box>
    );
}
