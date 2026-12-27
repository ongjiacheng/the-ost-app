import { useState } from "react";
import { useNavigate } from "react-router";
import Autocomplete from "@mui/material/Autocomplete";
import TextField from "@mui/material/TextField";
import Box from "@mui/material/Box";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";

import FacebookIcon from "@mui/icons-material/Facebook";
import InstagramIcon from "@mui/icons-material/Instagram";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import YouTubeIcon from "@mui/icons-material/YouTube";
import StationCode from "../components/StationCode";
import StopCode from "../components/StopCode";

export function meta() {
    return [{ title: "About | One Stop Transport" }];
}

export default function Home() {
    const navigate = useNavigate();
    const [options, setOptions] = useState<[string, string][]>([]);
    const [status, setStatus] = useState("idle");
    const [search, setSearch] = useState("");
    const [open, setOpen] = useState(false);
    return (
        <Box sx={{ width: "100%", px: { xs: 1, sm: 3 }, py: { xs: 4, sm: 7 }, textAlign: "center" }}>
            <Typography component="h1" variant="h3" sx={{ py: 0, mb: 4, fontSize: { xs: "2rem", sm: "2.75rem" }, letterSpacing: "-0.03em", lineHeight: 1.2 }}>
                Welcome to One Stop Transport
            </Typography>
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
                    const Code = /^\/(station|line)\//.test(to) ? StationCode : StopCode;
                    const codes = to.startsWith("/pc/") ? [] : to.startsWith("/station/") ? label.match(/^(?:[A-Z]{2}\d*[A-Z]?\s+)+/)?.[0].trim().split(/\s+/) ?? [] : [label.split(" ")[0]];
                    return <Box component="li" key={key} {...props} sx={{ gap: 0.5 }}>
                        {codes.map(code => <Code key={code} code={code} />)}
                        <Box component="span" sx={{ ml: codes.length ? 0.5 : 0 }}>{label.slice(codes.join(" ").length).trim()}</Box>
                    </Box>;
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
                        setOptions(await response.json());
                        setStatus("ready");
                    } catch {
                        setStatus("error");
                    }
                }}
                filterOptions={(options, { inputValue }) => options.filter(([label]) => inputValue.trim().toLowerCase().split(/\s+/).every(word => label.toLowerCase().includes(word))).slice(0, 30)}
                onChange={(_, option) => { if (option) navigate(option[1]); }}
                renderInput={params => <TextField {...params} label="Search" />}
            />
            <Stack direction={{ xs: "column", md: "row" }} spacing={{ xs: 4, md: 6 }} sx={{ mt: 6, textAlign: "left" }}>
                <Box component="section" sx={{ flex: 1, minWidth: 0 }}>
                    <Typography component="h2" variant="h6" sx={{ py: 0, mb: 1.5 }}>About Us</Typography>
                    <Stack spacing={2} sx={{ color: "text.secondary", "& p": { lineHeight: 1.85 } }}>
                        <Typography>Founded in 2015, One Stop Transport is an interest group about all things transportation, comprising alumni from the School of Science and Technology, Singapore.</Typography>
                        <Typography>We are best known for our video works about the walk-cycle-ride travel modes, uploaded on 4 YouTube channels: 3449 Hyperlapses, Alvetor Transport, TheMainTrain, and Transit Evolution.</Typography>
                        <Typography>From the well-received bus service route visuals and park connector bikethroughs, to rides in Singapore and abroad, there is truly something for everyone!</Typography>
                    </Stack>
                </Box>
                <Box component="section" sx={{ flex: 1, minWidth: 0 }}>
                    <Typography component="h2" variant="h6" sx={{ py: 0, mb: 1.5 }}>About This Website</Typography>
                    <Stack spacing={2} sx={{ color: "text.secondary", "& p": { lineHeight: 1.85 } }}>
                        <Typography>Since mid-2026, we have been working on this website to encapsulate the works of One Stop Transport on YouTube, and to serve as a unique travel guide that integrates maps with videos.</Typography>
                        <Typography>This is made possible through the use of OpenStreetMap open-source geospatial mapping, optical character recognition of our YouTube videos, and metadata extraction from our Final Cut Pro libraries.</Typography>
                        <Typography>We have also integrated bus route, bus arrival, train schedule, and train crowd information from LTA Datamall. Soon, we will feature more videos, add a blog, and integrate a passenger volume visualiser.</Typography>
                    </Stack>
                </Box>
            </Stack>
            <Stack direction="row" spacing={1} sx={{ justifyContent: "center", mt: 4, color: "text.secondary" }}>
                <IconButton component="a" href="https://tinyurl.com/osthyperlapse"><YouTubeIcon /></IconButton>
                <IconButton component="a" href="https://www.instagram.com/onestoptransport"><InstagramIcon /></IconButton>
                <IconButton component="a" href="https://www.facebook.com/OneStopTransportSG"><FacebookIcon /></IconButton>
                <IconButton component="a" href="https://www.linkedin.com/company/one-stop-transport-sg"><LinkedInIcon /></IconButton>
            </Stack>
        </Box>
    )
}
