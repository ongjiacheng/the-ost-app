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
import InputBase from "@mui/material/InputBase";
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

const actions = [
    { key: "bus", name: "Bus routes", label: "Refresh Bus Routes" },
    { key: "index", name: "Stop & station indexes", label: "Refresh Indexes" },
    { key: "train", name: "Rail schedule", label: "Refresh Rail Schedule" },
    { key: "map-bus", name: "Bus map", label: "Refresh Bus Map" },
    { key: "map-rail", name: "Rail map", label: "Refresh Rail Map" },
    { key: "hyperlapse", name: "Bus hyperlapses", label: "Refresh Hyperlapses" },
    { key: "playlists", name: "YouTube playlists", label: "Refresh Playlists" },
    { key: "sitemap", name: "Sitemap", label: "Refresh Sitemap" },
] as const;

function ActionButton({ action, label, secret }: { action: string; label: string; secret: string }) {
    const revalidator = useRevalidator();
    const [running, setRunning] = useState(false);
    const [status, setStatus] = useState("");
    const [failed, setFailed] = useState(false);

    async function trigger() {
        setRunning(true);
        setFailed(false);
        setStatus("Starting...");
        try {
            const body = new FormData();
            body.set("secret", secret);
            body.set("update", action);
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

    return (
        <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
            <Button
                variant="contained"
                size="small"
                onClick={trigger}
                disabled={!secret || running}
                sx={{ whiteSpace: "nowrap" }}
            >
                {running ? "Loading..." : label}
            </Button>
            {status && (
                <Typography variant="caption" color={failed ? "error" : "text.secondary"}>
                    {status}
                </Typography>
            )}
        </Stack>
    );
}

export function meta() {
    return [{ title: "DataCaller | One Stop Transport" }];
}

export async function loader() {
    return (await fetchJson<Record<string, string>>("updated.json", { optional: true, cache: "no-store" })) ?? {};
}

export default function Infobar() {
    const updated = useLoaderData<typeof loader>();
    const fetcher = useFetcher<string>();
    const [service, setService] = useState("");
    const [direction, setDirection] = useState("1");
    const [channel, setChannel] = useState("TE");

    const uploader = useFetcher<string>({ key: "upload-timecodes" });
    const [secret, setSecret] = useState("");
    const [open, setOpen] = useState(false);
    const [file, setFile] = useState<File | null>(null);

    function load() {
        fetcher.submit(
            { secret, ServiceNo: service, Direction: direction, Channel: channel },
            { method: "post", action: "/api/infobar" }
        );
    }

    function copy() {
        if (fetcher.data) navigator.clipboard.writeText(fetcher.data);
    }

    return (
        <Container>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "DataCaller" }]}
                title="DataCaller 6.3"
            />
            <Typography sx={{ mb: 2 }}>29 Dec 2026: Revised implementation. Introduce access control to infobar generation.</Typography>
            <TextField label="Password" type="password" size="small" value={secret} onChange={event => setSecret(event.target.value)} fullWidth sx={{ mt: 2 }} />
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ alignItems: "stretch", mt: 2 }}>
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

            <Button variant="contained" onClick={load} disabled={!secret || fetcher.state !== "idle"} sx={{ mt: 2 }}>
                {fetcher.state === "idle" ? "Generate infobar" : "Loading..."}
            </Button>
            {(fetcher.state === "idle" && fetcher.data === "") &&
                <Typography color="error" sx={{ pt: 2 }}>Invalid service.</Typography>
            }
            {fetcher.data === "Invalid password." && (
                <Typography color="error" sx={{ pt: 2 }}>{fetcher.data}</Typography>
            )}
            {fetcher.data && fetcher.data !== "Invalid password." && (
                <Paper variant="outlined" sx={{ mt: 3, p: 2 }}>
                    <Button startIcon={<ContentCopyIcon />} onClick={copy} sx={{ m: 1 }}>
                        Copy
                    </Button>
                    <Button
                        startIcon={<DownloadIcon />}
                        component="a"
                        href={`data:text/plain;charset=utf-8,${encodeURIComponent(fetcher.data)}`}
                        download={`${service}.txt`}
                        sx={{ m: 1 }}
                    >
                        Download
                    </Button>
                    <Box sx={{ fontFamily: "monospace", textAlign: "left", whiteSpace: "pre-wrap" }}>
                        {fetcher.data}
                    </Box>
                </Paper>
            )}

            <Stack spacing={2} sx={{ mt: 4 }}>
                <TableContainer sx={{ maxWidth: "100%", overflowX: "auto" }}>
                    <Table size="small">
                        <TableHead>
                            <TableRow>
                                <TableCell>Data source</TableCell>
                                <TableCell>Last updated</TableCell>
                                <TableCell>Actions</TableCell>
                            </TableRow>
                        </TableHead>
                        <TableBody>
                            {actions.map(({ key, name, label }) => (
                                <TableRow key={key}>
                                    <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>{name}</TableCell>
                                    <TableCell sx={{ whiteSpace: "nowrap" }}>
                                        {updated[key] ? new Date(updated[key]).toLocaleString() : "Unknown"}
                                    </TableCell>
                                    <TableCell>
                                        <ActionButton action={key} label={label} secret={secret} />
                                    </TableCell>
                                </TableRow>
                            ))}
                            <TableRow>
                                <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>Stop timecodes</TableCell>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {updated["upload-timecodes"] ? new Date(updated["upload-timecodes"]).toLocaleString() : "Unknown"}
                                </TableCell>
                                <TableCell>
                                    <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
                                        <Button
                                            variant="contained"
                                            size="small"
                                            onClick={() => setOpen(true)}
                                            disabled={!secret || uploader.state !== "idle"}
                                            sx={{ whiteSpace: "nowrap" }}
                                        >
                                            {uploader.state === "idle" ? "Upload timecodes" : "Uploading..."}
                                        </Button>
                                        {uploader.data && (
                                            <Typography variant="caption" color={uploader.data.startsWith("Invalid") ? "error" : "text.secondary"}>
                                                {uploader.data}
                                            </Typography>
                                        )}
                                    </Stack>
                                </TableCell>
                            </TableRow>
                        </TableBody>
                    </Table>
                </TableContainer>
            </Stack>

            <Dialog open={open} onClose={() => setOpen(false)}>
                <DialogTitle>Upload stop timecodes</DialogTitle>
                <DialogContent>
                    <Typography sx={{ mb: 2 }}>Choose a JSON file with timecodes of the format (svcNo)_(dir).json.</Typography>
                    <Button component="label" variant="outlined">
                        {file?.name ?? "Choose JSON file"}
                        <InputBase
                            type="file"
                            slots={{ root: "span" }}
                            sx={{ display: "none" }}
                            slotProps={{ input: { accept: ".json,application/json" } }}
                            onChange={event => setFile((event.target as HTMLInputElement).files?.[0] ?? null)}
                        />
                    </Button>
                </DialogContent>
                <DialogActions>
                    <Button onClick={() => setOpen(false)}>Cancel</Button>
                    <Button
                        variant="contained"
                        disabled={!secret || !file || !/^\d+[A-Za-z]?_[12]\.json$/.test(file.name) || uploader.state !== "idle"}
                        onClick={() => {
                            if (!file) return;
                            const form = new FormData();
                            Object.entries({ secret, update: "upload-timecodes", file }).forEach(([key, value]) => form.set(key, value));
                            uploader.submit(form, { method: "post", action: "/api/update", encType: "multipart/form-data" });
                            setOpen(false);
                        }}
                    >
                        {uploader.state === "idle" ? "Upload" : "Uploading..."}
                    </Button>
                </DialogActions>
            </Dialog>
        </Container>
    );
}
