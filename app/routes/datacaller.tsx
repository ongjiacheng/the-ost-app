import { useState } from "react";
import { Link as RouterLink, useFetcher, useLoaderData } from "react-router";

import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
import Link from "@mui/material/Link";
import MenuItem from "@mui/material/MenuItem";
import Paper from "@mui/material/Paper";
import Select from "@mui/material/Select";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Typography from "@mui/material/Typography";

import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";

import { storageUrl } from "../constants";

const channels = [
    { value: "3449", label: "3449 Hyperlapses" },
    { value: "AT", label: "Alvetor Transport" },
    { value: "TMT", label: "TheMainTrain" },
    { value: "TE", label: "Transit Evolution" }
] as const;

export function meta() {
    return [{ title: "DataCaller | One Stop Transport" }];
}

export async function loader() {
    const [bus, train, map, youtube, crowd] = await Promise.all(
        ["bus/updated.json", "train/updated.json", "map/updated.json", "hyperlapse/updated.json", "crowd.json"].map(async path => {
            const response = await fetch(`${storageUrl}/${path}`, { cache: "no-store" }).catch(() => null);
            if (!response?.ok) return null;
            const data = await response.json();
            return (path === "crowd.json" ? data.updated : data) as string | null;
        })
    );
    return { bus, train, map, youtube, crowd };
}

export default function Infobar() {
    const { bus: busUpdated, train: trainUpdated, map: mapUpdated, youtube: youtubeUpdated, crowd } = useLoaderData<typeof loader>();
    const fetcher = useFetcher<string>();
    const [service, setService] = useState("");
    const [direction, setDirection] = useState("1");
    const [channel, setChannel] = useState("TE");

    const updater = useFetcher<string>();
    const [secret, setSecret] = useState("");
    const [timecodeDialogOpen, setTimecodeDialogOpen] = useState(false);
    const [timecodeFile, setTimecodeFile] = useState<File | null>(null);

    function requestInfobar() {
        const params = new URLSearchParams({
            ServiceNo: service,
            Direction: direction,
            Channel: channel,
        });
        fetcher.load(`/api/infobar?${params.toString()}`);
    }

    function copyTxt() {
        if (fetcher.data) navigator.clipboard.writeText(fetcher.data);
    }

    return (
        <Container>
            <Breadcrumbs aria-label="Breadcrumb"><Link component={RouterLink} to="/" underline="hover">Home</Link><Typography color="text.primary" aria-current="page">DataCaller</Typography></Breadcrumbs>
            <Box sx={{ py: 2, textAlign: { xs: "center", sm: "left" } }}>
                <Typography component="h1" variant="h2" sx={{ py: 0, textAlign: "center" }}>DataCaller 6.2.1</Typography>
            </Box>
            <Typography sx={{ mb: 2 }}>27 Oct 2026: Add functionality to update data online.</Typography>
            <TableContainer sx={{ mb: 2, maxWidth: "100%", overflowX: "auto" }}>
                <Table size="small" sx={{ width: "fit-content", mx: "auto" }}>
                    <TableHead>
                        <TableRow>
                            <TableCell align="center">Data source</TableCell>
                            <TableCell align="center">Bus routes</TableCell>
                            <TableCell align="center">Train schedules</TableCell>
                            <TableCell align="center">Crowd forecast</TableCell>
                            <TableCell align="center">Map geometries</TableCell>
                            <TableCell align="center">Video details</TableCell>
                        </TableRow>
                    </TableHead>
                    <TableBody>
                        <TableRow>
                            <TableCell align="center" component="th" scope="row">Last updated</TableCell>
                            <TableCell align="center">{busUpdated ? new Date(busUpdated).toLocaleString() : "Unknown"}</TableCell>
                            <TableCell align="center">{trainUpdated ? new Date(trainUpdated).toLocaleString() : "Unknown"}</TableCell>
                            <TableCell align="center">{crowd ? new Date(crowd).toLocaleString() : "Unknown"}</TableCell>
                            <TableCell align="center">{mapUpdated ? new Date(mapUpdated).toLocaleString() : "Unknown"}</TableCell>
                            <TableCell align="center">{youtubeUpdated ? new Date(youtubeUpdated).toLocaleString() : "Unknown"}</TableCell>
                        </TableRow>
                    </TableBody>
                </Table>
            </TableContainer>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "stretch", mt: 4 }}>
                <TextField label="Service" size="small" value={service} onChange={event => setService(event.target.value.toUpperCase().replace(/E/g, "e"))} required fullWidth />
                <FormControl fullWidth size="small">
                    <InputLabel id="direction">Direction</InputLabel>
                    <Select labelId="direction" label="Direction" value={direction} onChange={event => setDirection(event.target.value)}>
                        <MenuItem value="1">Direction 1</MenuItem>
                        <MenuItem value="2">Direction 2</MenuItem>
                    </Select>
                </FormControl>
                <FormControl fullWidth size="small">
                    <InputLabel id="channel">Channel</InputLabel>
                    <Select labelId="channel" label="Channel" value={channel} onChange={event => setChannel(event.target.value as typeof channel)}>
                        {channels.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                    </Select>
                </FormControl>
            </Stack>

            <Button variant="contained" onClick={requestInfobar} disabled={fetcher.state !== "idle"} sx={{ mt: 2 }}>
                {fetcher.state === "idle" ? "Generate infobar" : "Loading..."}
            </Button>
            {(fetcher.state === "idle" && fetcher.data === "") &&
                <Typography sx={{ pt: 2 }}>Enter a valid service!</Typography>
            }
            {fetcher.data && (
                <Paper variant="outlined" sx={{ mt: 3, p: 2 }}>
                    <Button startIcon={<ContentCopyIcon />} onClick={copyTxt} sx={{ m: 1 }}>
                        Copy
                    </Button>
                    <Button startIcon={<DownloadIcon />} component="a"
                        href={`data:text/plain;charset=utf-8,${encodeURIComponent(fetcher.data)}`} download={`${service}.txt`} sx={{ m: 1 }}>
                        Download
                    </Button>
                    <Box sx={{ fontFamily: "monospace", textAlign: "left", whiteSpace: "pre-wrap" }}>
                        {fetcher.data}
                    </Box>
                </Paper>
            )}

            <Stack spacing={2} sx={{ mt: 4 }}>
                <TextField label="Password" type="password" size="small" value={secret} onChange={event => setSecret(event.target.value)} fullWidth />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "center", flexWrap: { sm: "wrap" }, justifyContent: "center" }}>
                    <Button variant="contained" onClick={() => updater.submit({ secret, update: "bus" }, { method: "post", action: "/api/update" })} disabled={updater.state !== "idle"} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                        {updater.formData?.get("update") === "bus" && updater.state !== "idle" ? "Loading..." : "Refresh Datamall"}
                    </Button>
                    <Button variant="contained" onClick={() => updater.submit({ secret, update: "train" }, { method: "post", action: "/api/update" })} disabled={updater.state !== "idle"} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                        {updater.formData?.get("update") === "train" && updater.state !== "idle" ? "Loading..." : "Refresh GTFS"}
                    </Button>
                    <Button variant="contained" onClick={() => updater.submit({ secret, update: "crowd" }, { method: "post", action: "/api/update" })} disabled={updater.state !== "idle"} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                        {updater.formData?.get("update") === "crowd" && updater.state !== "idle" ? "Loading..." : "Refresh Crowd"}
                    </Button>
                    <Button variant="contained" onClick={() => updater.submit({ secret, update: "map" }, { method: "post", action: "/api/update" })} disabled={updater.state !== "idle"} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                        {updater.formData?.get("update") === "map" && updater.state !== "idle" ? "Loading..." : "Refresh OpenStreetMap"}
                    </Button>
                    <Button variant="contained" onClick={() => updater.submit({ secret, update: "hyperlapse" }, { method: "post", action: "/api/update" })} disabled={updater.state !== "idle"} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                        {updater.formData?.get("update") === "hyperlapse" && updater.state !== "idle" ? "Loading..." : "Refresh YouTube"}
                    </Button>
                    <Button variant="contained" onClick={() => setTimecodeDialogOpen(true)} disabled={updater.state !== "idle"} sx={{ whiteSpace: "nowrap", flexShrink: 0 }}>
                        Upload timecodes
                    </Button>
                </Stack>
            </Stack>
            <Typography sx={{ pt: 2 }}>{updater.data}</Typography>

            <Dialog open={timecodeDialogOpen} onClose={() => setTimecodeDialogOpen(false)}>
                <DialogTitle>Upload stop timecodes</DialogTitle>
                <DialogContent>
                    <Typography sx={{ mb: 2 }}>Choose a JSON file with timecodes of the format (svcNo)_(dir).json.</Typography>
                    <Button component="label" variant="outlined">
                        {timecodeFile?.name ?? "Choose JSON file"}
                        <input type="file" accept=".json,application/json" hidden onChange={event => setTimecodeFile(event.target.files?.[0] ?? null)} />
                    </Button>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setTimecodeDialogOpen(false)}>Cancel</Button>
                    <Button
                        variant="contained"
                        disabled={!timecodeFile || !/^\d+[A-Za-z]?_[12]\.json$/.test(timecodeFile.name) || updater.state !== "idle"}
                        onClick={() => {
                            if (!timecodeFile) return;
                            const formData = new FormData();
                            Object.entries({ secret, update: "upload-timecodes", file: timecodeFile }).forEach(([key, value]) => formData.set(key, value));
                            updater.submit(formData, { method: "post", action: "/api/update", encType: "multipart/form-data" });
                            setTimecodeDialogOpen(false);
                        }}
                    >
                        {updater.state === "idle" ? "Upload" : "Uploading..."}
                    </Button>
                </DialogActions>
            </Dialog>
        </Container>
    );
}
