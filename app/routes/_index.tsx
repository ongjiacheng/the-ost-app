import { useState } from "react";
import { useNavigate } from "react-router";

import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import CircularProgress from "@mui/material/CircularProgress";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import YouTubeIcon from "@mui/icons-material/YouTube";

import StationCaplet from "../components/caplet/StationCaplet";
import StopCaplet from "../components/caplet/StopCaplet";
import { getCache, setCache } from "../lib/cache";

type Option = [string, string, ([number, number] | [number, number][])?];

const distance = ([x, y]: [number, number], target: [number, number] | [number, number][]) => {
    const meter = ([u, v]: [number, number]) => Math.hypot((u - x) * Math.cos(y * Math.PI / 180), v - y) * 111_320;
    return typeof target[0] === "number" ? meter(target as [number, number]) : Math.min(...(target as [number, number][]).map(meter));
};

export function meta() {
    return [{ title: "About | One Stop Transport" }];
}

export default function Home() {
    const navigate = useNavigate(), saved = getCache<Option[]>("index");
    const [options, setOptions] = useState<Option[]>(() => saved ?? []);
    const [status, setStatus] = useState(() => saved ? "ready" : "idle");
    const [search, setSearch] = useState("");
    const [open, setOpen] = useState(false);
    const [coords, setCoords] = useState<[number, number] | null>(null);
    const [locating, setLocating] = useState(false);
    const [geo, setGeo] = useState("");

    const load = async () => {
        if (status === "loading" || status === "ready") return;
        setStatus("loading");
        try {
            const response = await fetch("/index.json");
            if (!response.ok) throw new Error("Search unavailable");
            setOptions(setCache("index", await response.json()));
            setStatus("ready");
        } catch {
            setStatus("error");
        }
    };

    const locate = () => {
        if (coords) { setCoords(null); setGeo(""); return; }
        if (!navigator.geolocation) { setGeo("Location unavailable"); return; }
        setGeo("");
        setLocating(true);
        void load();
        navigator.geolocation.getCurrentPosition(
            ({ coords: { longitude, latitude } }) => { setCoords([longitude, latitude]); setLocating(false); setOpen(true); },
            () => { setGeo("Location unavailable"); setLocating(false); },
            { maximumAge: 60_000, timeout: 10_000 }
        );
    };

    return (
        <Box sx={{ py: 5, textAlign: "center" }}>
            <Typography variant="h3" sx={{ py: 4 }}>Welcome to One Stop Transport</Typography>
            <Autocomplete
                sx={{ maxWidth: 640, mx: "auto", mb: 2, textAlign: "left" }}
                options={options}
                inputValue={search}
                onInputChange={(_, value) => setSearch(value)}
                open={open && (Boolean(coords) || search.trim().length >= 1)}
                onClose={() => setOpen(false)}
                getOptionLabel={option => option[0]}
                getOptionKey={option => option[1]}
                renderOption={({ key, ...props }, [label, to, target]) => {
                    const Code = /^\/(station|train)\//.test(to) ? StationCaplet : StopCaplet;
                    const codes = to.startsWith("/pc/")
                        ? []
                        : to.startsWith("/station/")
                            ? label.match(/^(?:[A-Z]{2}\d*[A-Z]?\s+)+/)?.[0].trim().split(/\s+/) ?? []
                            : [label.split(" ")[0]];
                    const meters = coords && target ? distance(coords, target) : undefined;
                    return (
                        <Box component="li" key={key} {...props} sx={{ gap: 0.5 }}>
                            {codes.map(code => <Code key={code} code={code} />)}
                            <Box component="span" sx={{ ml: codes.length ? 0.5 : 0 }}>{label.slice(codes.join(" ").length).trim()}</Box>
                            {meters !== undefined && (
                                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: "auto", whiteSpace: "nowrap" }}>
                                    {meters < 1000 ? `${Math.round(meters)} m` : `${(meters / 1000).toFixed(1)} km`}
                                </Typography>
                            )}
                        </Box>
                    );
                }}
                loading={status === "loading" || locating}
                noOptionsText={status === "error" ? "Search unavailable" : coords ? "No nearby matches" : "No matches"}
                onOpen={() => { setOpen(true); void load(); }}
                filterOptions={(list, { inputValue: value }) => {
                    const words = value.trim().toLowerCase().split(/\s+/).filter(Boolean);
                    const matched = list.filter(([label, , target]) =>
                        (!coords || target)
                        && words.every(word => label.toLowerCase().split(/\s+/).some(part => part.startsWith(word)))
                    );
                    if (coords) matched.sort((a, b) => distance(coords, a[2]!) - distance(coords, b[2]!));
                    return matched.slice(0, 30);
                }}
                onChange={(_, option) => { if (option) navigate(option[1]); }}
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
