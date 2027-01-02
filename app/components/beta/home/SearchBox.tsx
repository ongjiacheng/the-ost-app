import MyLocationIcon from "@mui/icons-material/MyLocation";
import { Autocomplete, Box, CircularProgress, IconButton, TextField } from "@mui/material";
import { useHomeSearch } from "../../../hooks/beta/useHomeSearch";
import { filterSearchOptions } from "../../../lib/beta/search";
import SearchOption from "./SearchOption";

export default function SearchBox() {
    const { options, status, search, setSearch, open, show, close, select, coords, locating, geo, locate } = useHomeSearch();
    return (
        <Autocomplete
            sx={{ maxWidth: 640, mx: "auto", mb: 2, textAlign: "left" }}
            options={options}
            inputValue={search}
            onInputChange={(_, value) => setSearch(value)}
            open={open && (Boolean(coords) || search.trim().length >= 1)}
            onClose={close}
            getOptionLabel={option => option.label}
            getOptionKey={option => option.to}
            isOptionEqualToValue={(a, b) => a.to === b.to}
            renderOption={({ key, ...props }, option) => (
                <Box component="li" key={key} {...props} sx={{ gap: 0.5 }}><SearchOption option={option} /></Box>
            )}
            loading={status === "loading" || locating}
            noOptionsText={status === "error" ? "Search unavailable" : coords ? "No nearby matches" : "No matches"}
            onOpen={show}
            filterOptions={(list, { inputValue: value }) => filterSearchOptions(list, value, coords)}
            onChange={(_, option) => select(option)}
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
