import { useState } from "react";
import { useFetcher, useLoaderData, useRevalidator } from "react-router";

import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import FormControl from "@mui/material/FormControl";
import InputLabel from "@mui/material/InputLabel";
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

import Header from "../components/Header";
import { fetchJson } from "../server/storage";

const channels = [
    { value: "3449", label: "3449 Hyperlapses" },
    { value: "AT", label: "Alvetor Transport" },
    { value: "TMT", label: "TheMainTrain" },
    { value: "TE", label: "Transit Evolution" },
] as const;

type Source =
    | { key: string; name: string; label: string }
    | { key: string; name: string; label: string; title: string; prompt: string; accept: string; pattern: RegExp };

const sources: Source[] = [
    { key: "bus", name: "Bus routes", label: "Refresh Bus Routes" },
    { key: "train", name: "Train schedule", label: "Refresh Train Schedule" },
    { key: "index", name: "Stop & station indexes", label: "Refresh Indexes" },
    { key: "map-bus", name: "Bus map", label: "Refresh Bus Map" },
    { key: "map-train", name: "Train map", label: "Refresh Train Map" },
    { key: "pv-bus", name: "Bus passenger volumes", label: "Refresh Bus Volumes" },
    { key: "pv-train", name: "Train passenger volumes", label: "Refresh Train Volumes" },
    {
        key: "upload-pv",
        name: "Passenger volumes",
        label: "Upload Volumes",
        title: "Upload passenger volumes",
        prompt: "Choose a CSV file of the format origin_destination_(bus|train)_(YYYYMM).csv.",
        accept: ".csv,text/csv",
        pattern: /^origin_destination_(bus|train)_\d{6}\.csv$/i,
    },
    { key: "hyperlapse", name: "Bus hyperlapses", label: "Refresh Hyperlapses" },
    {
        key: "upload-timecodes",
        name: "Stop timecodes",
        label: "Upload Timecodes",
        title: "Upload stop timecodes",
        prompt: "Choose a JSON file with timecodes of the format (svcNo)_(dir).json.",
        accept: ".json,application/json",
        pattern: /^\d+[A-Za-z]?_[12]\.json$/,
    },
    {
        key: "upload-bikethrough",
        name: "Park connectors",
        label: "Upload Bikethrough",
        title: "Upload park connectors",
        prompt: "Choose bikethrough.geojson and/or connector JSON files.",
        accept: ".json,.geojson,application/json,application/geo+json",
        pattern: /^(?:bikethrough\.geojson|(?!bikethrough\.json$)[a-z0-9'-]+\.json)$/,
    },
    { key: "playlists", name: "YouTube playlists", label: "Refresh Playlists" },
    { key: "sitemap", name: "Sitemap", label: "Refresh Sitemap" },
];

function useUpdate() {
    const revalidator = useRevalidator();
    const [running, setRunning] = useState(false);
    const [status, setStatus] = useState("");
    const [failed, setFailed] = useState(false);

    async function run(body: FormData) {
        setRunning(true);
        setFailed(false);
        setStatus("Starting...");
        try {
            const response = await fetch("/api/update", { method: "POST", body });
            if (!response.ok || !response.body) {
                setFailed(true);
                setStatus(await response.text());
                return;
            }
            const reader = response.body.getReader();
            const decoder = new TextDecoder();
            let buffer = "";
            while (true) {
                const { done, value } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const parts = buffer.split("\n\n");
                buffer = parts.pop() ?? "";
                for (const part of parts) {
                    if (!part.startsWith("data: ")) continue;
                    const event: { status?: string; done?: boolean; error?: string } = JSON.parse(part.slice(6));
                    if (event.error) {
                        setFailed(true);
                        setStatus(event.error);
                    } else if (event.status) {
                        setStatus(event.status);
                    }
                    if (event.done) revalidator.revalidate();
                }
            }
        } catch (error) {
            setFailed(true);
            setStatus(error instanceof Error ? error.message : String(error));
        } finally {
            setRunning(false);
        }
    }

    return { running, status, failed, run };
}

function ActionButton({ action, label, secret }: { action: string; label: string; secret: string }) {
    const { running, status, failed, run } = useUpdate();

    function trigger() {
        const body = new FormData();
        body.set("secret", secret);
        body.set("update", action);
        void run(body);
    }

    return (
        <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
            <Button variant="contained" size="small" onClick={trigger} disabled={!secret || running} sx={{ whiteSpace: "nowrap" }}>
                {running ? "Loading..." : label}
            </Button>
            {status && <Typography variant="caption" color={failed ? "error" : "text.secondary"}>{status}</Typography>}
        </Stack>
    );
}

function UploadButton({
    action, label, title, prompt, accept, pattern, secret,
}: {
    action: string; label: string; title: string; prompt: string; accept: string; pattern: RegExp; secret: string;
}) {
    const { running, status, failed, run } = useUpdate();
    const [open, setOpen] = useState(false);
    const [files, setFiles] = useState<File[]>([]);

    function submit() {
        if (!files.length) return;
        const form = new FormData();
        form.set("secret", secret);
        form.set("update", action);
        files.forEach(file => form.append("file", file));
        setOpen(false);
        setFiles([]);
        void run(form);
    }

    return (
        <>
            <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                <Button
                    variant="contained" size="small" onClick={() => setOpen(true)}
                    disabled={!secret || running} sx={{ whiteSpace: "nowrap" }}
                >
                    {running ? "Uploading..." : label}
                </Button>
                {status && <Typography variant="caption" color={failed ? "error" : "text.secondary"}>{status}</Typography>}
            </Stack>
            <Dialog open={open} onClose={() => setOpen(false)}>
                <DialogTitle>{title}</DialogTitle>
                <DialogContent>
                    <Typography sx={{ mb: 2 }}>{prompt}</Typography>
                    <Button component="label" variant="outlined">
                        {files.length === 1 ? files[0].name : files.length ? `${files.length} files selected` : "Choose files"}
                        <input
                            type="file"
                            hidden
                            multiple
                            accept={accept}
                            onChange={event => setFiles(Array.from(event.target.files ?? []))}
                        />
                    </Button>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpen(false)}>Cancel</Button>
                    <Button
                        variant="contained"
                        disabled={!secret || !files.length || !files.every(file => pattern.test(file.name)) || running}
                        onClick={submit}
                    >
                        {running ? "Uploading..." : "Upload"}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}

function Infobar({ secret }: { secret: string }) {
    const fetcher = useFetcher<string>();
    const [service, setService] = useState("");
    const [direction, setDirection] = useState("1");
    const [channel, setChannel] = useState("TE");

    function load() {
        fetcher.submit({ secret, ServiceNo: service, Direction: direction, Channel: channel }, { method: "post", action: "/api/infobar" });
    }

    function copy() {
        if (fetcher.data) navigator.clipboard.writeText(fetcher.data);
    }

    return (
        <>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "stretch", mt: 2 }}>
                <TextField
                    label="Service" size="small" value={service}
                    onChange={event => setService(event.target.value.toUpperCase().replace(/E/g, "e"))} required fullWidth
                />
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
            <Button variant="contained" onClick={load} disabled={!secret || fetcher.state !== "idle"} sx={{ mt: 2 }}>
                {fetcher.state === "idle" ? "Generate infobar" : "Loading..."}
            </Button>
            {(fetcher.state === "idle" && fetcher.data === "") && <Typography color="error" sx={{ pt: 2 }}>Invalid service.</Typography>}
            {fetcher.data === "Invalid password." && <Typography color="error" sx={{ pt: 2 }}>{fetcher.data}</Typography>}
            {fetcher.data && fetcher.data !== "Invalid password." && (
                <Paper variant="outlined" sx={{ mt: 3, p: 2 }}>
                    <Button startIcon={<ContentCopyIcon />} onClick={copy} sx={{ m: 1 }}>Copy</Button>
                    <Button
                        startIcon={<DownloadIcon />}
                        component="a"
                        href={`data:text/plain;charset=utf-8,${encodeURIComponent(fetcher.data)}`}
                        download={`${service}.txt`}
                        sx={{ m: 1 }}
                    >
                        Download
                    </Button>
                    <Box sx={{ fontFamily: "monospace", textAlign: "left", whiteSpace: "pre-wrap" }}>{fetcher.data}</Box>
                </Paper>
            )}
        </>
    );
}

function Updater({ secret, updated }: { secret: string; updated: Record<string, string> }) {
    return (
        <Stack spacing={2} sx={{ mt: 4 }}>
            <TableContainer sx={{ maxWidth: "100%", overflowX: "auto" }}>
                <Table size="small">
                    <TableHead>
                        <TableRow><TableCell>Data source</TableCell><TableCell>Last updated</TableCell><TableCell>Actions</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {sources.map(source => (
                            <TableRow key={source.key}>
                                <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>{source.name}</TableCell>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {updated[source.key] ? new Date(updated[source.key]).toLocaleString() : "Unknown"}
                                </TableCell>
                                <TableCell>
                                    {"accept" in source
                                        ? <UploadButton action={source.key} secret={secret} {...source} />
                                        : <ActionButton action={source.key} label={source.label} secret={secret} />}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Stack>
    );
}

export function meta() {
    return [{ title: "DataCaller | One Stop Transport" }];
}

export async function loader() {
    return (await fetchJson<Record<string, string>>("updated.json", { optional: true, cache: "no-store" })) ?? {};
}

export default function DataCaller() {
    const updated = useLoaderData<typeof loader>();
    const [secret, setSecret] = useState("");

    return (
        <Container>
            <Header breadcrumbs={[{ label: "Home", to: "/" }, { label: "DataCaller" }]} title="DataCaller 6.3" />
            <Typography sx={{ mb: 2 }}>29 Dec 2026: Revised implementation. Introduce access control to infobar generation.</Typography>
            <TextField
                label="Password" type="password" size="small" value={secret}
                onChange={event => setSecret(event.target.value)} fullWidth sx={{ mt: 2 }}
            />
            <Infobar secret={secret} />
            <Updater secret={secret} updated={updated} />
        </Container>
    );
}
