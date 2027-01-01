import { useState } from "react";
import { useNavigate } from "react-router";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { Autocomplete, Box, CircularProgress, IconButton, TextField } from "@mui/material";
import { useLocationSearch } from "../../hooks/useLocationSearch";
import { useSearch } from "../../hooks/useSearch";
import { filterSearchOptions } from "../../lib/search";
import SearchOption from "./SearchOption";

export default function SearchBox() {
    const navigate = useNavigate(), { options, status, load } = useSearch();
    const [search, setSearch] = useState(""), [open, setOpen] = useState(false);
    const { coords, locating, geo, locate } = useLocationSearch(load, () => setOpen(true));
    return (
        <Autocomplete
            sx={{ maxWidth: 640, mx: "auto", mb: 2, textAlign: "left" }}
            options={options}
            inputValue={search}
            onInputChange={(_, value) => setSearch(value)}
            open={open && (Boolean(coords) || search.trim().length >= 1)}
            onClose={() => setOpen(false)}
            getOptionLabel={option => option.label}
            getOptionKey={option => option.to}
            isOptionEqualToValue={(a, b) => a.to === b.to}
            renderOption={({ key, ...props }, option) => (
                <Box component="li" key={key} {...props} sx={{ gap: 0.5 }}><SearchOption option={option} /></Box>
            )}
            loading={status === "loading" || locating}
            noOptionsText={status === "error" ? "Search unavailable" : coords ? "No nearby matches" : "No matches"}
            onOpen={() => { setOpen(true); void load(); }}
            filterOptions={(list, { inputValue: value }) => filterSearchOptions(list, value, coords)}
            onChange={(_, option) => { if (option) navigate(option.to); }}
            renderInput={params => (
                <TextField
                    {...params}
                    label={coords ? "Search nearby" : "Search"}
                    error={Boolean(geo)}
                    helperText={geo || undefined}
                    slotProps={{
                        ...params.slotProps,
                        input: {
                            ...params.slotProps.input,
                            endAdornment: (
                                <>
                                    {locating && <CircularProgress color="inherit" size={18} />}
                                    <IconButton
                                        size="small" aria-label="Search nearby" disabled={locating}
                                        color={coords ? "primary" : "default"}
                                        onMouseDown={event => event.stopPropagation()}
                                        onClick={event => { event.stopPropagation(); locate(); }}
                                    >
                                        <MyLocationIcon fontSize="small" />
                                    </IconButton>
                                    {params.slotProps.input.endAdornment}
                                </>
                            ),
                        },
                    }}
                />
            )}
        />
    );
}
