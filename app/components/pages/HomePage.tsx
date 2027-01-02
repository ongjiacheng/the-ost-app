import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import YouTubeIcon from "@mui/icons-material/YouTube";
import { Autocomplete, Box, CircularProgress, IconButton, Stack, TextField, Typography } from "@mui/material";
import { useSearch } from "../../hooks/useSearch";
import { formatSearchDistance } from "../../lib/format";
import { getSearchDistance } from "../../lib/geometry";
import type { SearchOption } from "../../lib/transport";
import { BusCaplet, StationCaplet } from "../shared/Caplet";

export default function HomePage() {
    const { options, status, search, setSearch, open, show, close, select, coords, locating, geo, locate } = useSearch();
    return (
        <Box sx={{ py: 5 }}>
            <Autocomplete
                sx={{ maxWidth: "40rem", mx: "auto", textAlign: "left" }}
                options={options} inputValue={search} onInputChange={(_, value) => setSearch(value)}
                open={open && (Boolean(coords) || search.trim().length >= 1)} onClose={close} onOpen={show}
                getOptionLabel={option => option.label} getOptionKey={option => option.to} isOptionEqualToValue={(a, b) => a.to === b.to}
                renderOption={({ key, ...props }, { label, to, meters }) => {
                    const Code = /^\/(station|train)\//.test(to) ? StationCaplet : BusCaplet;
                    const codes = to.startsWith("/pc/") ? [] : to.startsWith("/station/")
                        ? label.match(/^(?:[A-Z]{2}\d*[A-Z]?\s+)+/)?.[0].trim().split(/\s+/) ?? [] : [label.split(" ")[0]];
                    return (
                        <Box component="li" key={key} {...props} sx={{ gap: 0.5 }}>
                            {codes.map(code => <Code key={code} code={code} />)}
                            <Box component="span" sx={{ ml: codes.length ? 0.5 : 0 }}>{label.slice(codes.join(" ").length).trim()}</Box>
                            {meters !== undefined && (
                                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: "auto", whiteSpace: "nowrap" }}>
                                    {formatSearchDistance(meters)}
                                </Typography>
                            )}
                        </Box>
                    );
                }}
                loading={status === "loading" || locating}
                noOptionsText={status === "error" ? "Search unavailable" : coords ? "No nearby matches" : "No matches"}
                filterOptions={(list, { inputValue: value }) => {
                    const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean), matches: SearchOption[] = [];
                    for (const option of list) {
                        if (!words.every(word => option.words.some(part => part.startsWith(word)))) continue;
                        if (coords) {
                            if (option.target) matches.push({ ...option, meters: getSearchDistance(coords, option.target) });
                        } else {
                            matches.push(option);
                            if (matches.length === 30) break;
                        }
                    }
                    return coords ? matches.sort((a, b) => a.meters! - b.meters!).slice(0, 30) : matches;
                }}
                onChange={(_, option) => select(option)}
                renderInput={params => (
                    <TextField
                        {...params} label={coords ? "Search nearby" : "Search"} error={Boolean(geo)} helperText={geo || undefined}
                        slotProps={{
                            ...params.slotProps,
                            input: {
                                ...params.slotProps.input,
                                endAdornment: (
                                    <>
                                        {locating && <CircularProgress color="inherit" size="1rem" />}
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
            <Typography variant="h5" sx={{ py: 2 }}>
                Founded in 2015, One Stop Transport is an interest group about all things transportation,
                comprising of alumni from the School of Science and Technology, Singapore.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                We are best known for our walk-cycle-ride videos across four YouTube channels:
                3449 Hyperlapses, Alvetor Transport, TheMainTrain, and Transit Evolution.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                From bus route visuals and park connector bikethroughs to explainers and joyrides in Singapore and abroad,
                we capture every way to get around.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                This site brings our videos together with LTA DataMall tools, like bus arrivals, train schedules,
                and passenger volume visualisations, all in one interactive interface!
            </Typography>
            <Stack direction="row" sx={{ justifyContent: "center", py: 2 }}>
                <IconButton component="a" href="https://tinyurl.com/osthyperlapse"><YouTubeIcon /></IconButton>
                <IconButton component="a" href="https://www.instagram.com/onestoptransport"><InstagramIcon /></IconButton>
                <IconButton component="a" href="https://www.facebook.com/OneStopTransportSG"><FacebookIcon /></IconButton>
                <IconButton component="a" href="https://www.linkedin.com/company/one-stop-transport-sg"><LinkedInIcon /></IconButton>
            </Stack>
        </Box>
    );
}
