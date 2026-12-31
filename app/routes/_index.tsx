import { useState } from "react";
import { useNavigate } from "react-router";

import Autocomplete from "@mui/material/Autocomplete";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";
import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import YouTubeIcon from "@mui/icons-material/YouTube";

import StationCaplet from "../components/StationCaplet";
import StopCaplet from "../components/StopCaplet";
import { getCache, setCache } from "../lib/cache";

export function meta() {
    return [{ title: "About | One Stop Transport" }];
}

export default function Home() {
    const navigate = useNavigate(), saved = getCache<[string, string][]>("index");
    const [options, setOptions] = useState<[string, string][]>(() => saved ?? []);
    const [status, setStatus] = useState(() => saved ? "ready" : "idle");
    const [search, setSearch] = useState("");
    const [open, setOpen] = useState(false);

    return (
        <Box sx={{ py: 5, textAlign: "center" }}>
            <Typography variant="h3" sx={{ py: 4 }}>Welcome to One Stop Transport</Typography>
            <Autocomplete
                sx={{ maxWidth: 640, mx: "auto", mb: 2, textAlign: "left" }}
                options={options}
                inputValue={search}
                onInputChange={(_, value) => setSearch(value)}
                open={open && search.trim().length >= 1}
                onClose={() => setOpen(false)}
                getOptionLabel={option => option[0]}
                getOptionKey={option => option[1]}
                renderOption={({ key, ...props }, [label, to]) => {
                    const Code = /^\/(station|train)\//.test(to) ? StationCaplet : StopCaplet;
                    const codes = to.startsWith("/pc/")
                        ? []
                        : to.startsWith("/station/")
                            ? label.match(/^(?:[A-Z]{2}\d*[A-Z]?\s+)+/)?.[0].trim().split(/\s+/) ?? []
                            : [label.split(" ")[0]];
                    return (
                        <Box component="li" key={key} {...props} sx={{ gap: 0.5 }}>
                            {codes.map(code => <Code key={code} code={code} />)}
                            <Box component="span" sx={{ ml: codes.length ? 0.5 : 0 }}>{label.slice(codes.join(" ").length).trim()}</Box>
                        </Box>
                    );
                }}
                loading={status === "loading"}
                noOptionsText={status === "error" ? "Search unavailable" : "No matches"}
                onOpen={async () => {
                    setOpen(true);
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
                }}
                filterOptions={(list, { inputValue: value }) => list.filter(([label]) =>
                    value.trim().toLowerCase().split(/\s+/).every(word => label.toLowerCase().split(/\s+/).some(part => part.startsWith(word)))
                ).slice(0, 30)}
                onChange={(_, option) => { if (option) navigate(option[1]); }}
                renderInput={params => <TextField {...params} label="Search" />}
            />
            <Typography variant="h5" sx={{ py: 2 }}>
                Founded in 2015, One Stop Transport is an interest group about all things transportation,
                comprising of alumni from the School of Science and Technology, Singapore.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                We are best known for our video works about the walk-cycle-ride travel modes, uploaded on 4 YouTube channels:
                3449 Hyperlapses, Alvetor Transport, TheMainTrain, and Transit Evolution.
            </Typography>
            <Typography variant="h5" sx={{ py: 2 }}>
                From the well-received bus service route visuals and park connector bikethroughs,
                to rides in Singapore and abroad, there is truly something for everyone!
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
