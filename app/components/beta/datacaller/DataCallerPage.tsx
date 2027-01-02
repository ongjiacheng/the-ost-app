import { useState } from "react";
import { useFetcher } from "react-router";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import {
    Box, Button, Container, Dialog, DialogActions, DialogContent, DialogTitle, FormControl, InputLabel, MenuItem, Paper, Select, Stack,
    Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { useUpdate } from "../../../hooks/useUpdate";
import { channels, sources, validUpload, type Channel, type Source } from "../../../lib/datacaller/sources";
import Header from "../shared/Header";
import type { Updates, UploadConfig } from "../../../lib/datacaller/types";

function UploadDialog({ config, disabled, close, run }: {
    config: UploadConfig; disabled: boolean; close: () => void; run: (files: File[]) => void;
}) {
    const [files, setFiles] = useState<File[]>([]);
    return (
        <Dialog open onClose={close}>
            <DialogTitle>{config.title}</DialogTitle>
            <DialogContent>
                <Typography sx={{ mb: 2 }}>{config.prompt}</Typography>
                <Button component="label" variant="outlined">
                    {files.length === 1 ? files[0].name : files.length ? `${files.length} files selected` : "Choose files"}
                    <input type="file" hidden multiple accept={config.accept} onChange={event => setFiles(Array.from(event.target.files ?? []))} />
                </Button>
            </DialogContent>
            <DialogActions>
                <Button onClick={close}>Cancel</Button>
                <Button variant="contained" disabled={disabled || !validUpload(config, files)} onClick={() => { close(); run(files); }}>
                    Upload
                </Button>
            </DialogActions>
        </Dialog>
    );
}

function UpdateButton({ source, secret }: { source: Source; secret: string }) {
    const { running, status, failed, run } = useUpdate(source.key, secret), [open, setOpen] = useState(false);
    const upload = "upload" in source ? source.upload : undefined;
    return (
        <Stack spacing={0.5} sx={{ alignItems: "flex-start" }}>
            <Button
                variant="contained" size="small" disabled={!secret || running} sx={{ whiteSpace: "nowrap" }}
                onClick={() => upload ? setOpen(true) : void run()}
            >
                {running ? upload ? "Uploading..." : "Loading..." : source.label}
            </Button>
            {status && <Typography variant="caption" color={failed ? "error" : "text.secondary"}>{status}</Typography>}
            {upload && open && <UploadDialog config={upload} disabled={!secret || running} close={() => setOpen(false)} run={run} />}
        </Stack>
    );
}

export default function DataCallerPage({ updated }: { updated: Updates }) {
    const fetcher = useFetcher<string>();
    const [secret, setSecret] = useState(""), [service, setService] = useState("");
    const [direction, setDirection] = useState("1"), [channel, setChannel] = useState<Channel>("TE");
    return (
        <Container>
            <Header breadcrumbs={[{ label: "Home", to: "/" }, { label: "DataCaller" }]} title="DataCaller 6.3" />
            <Typography sx={{ mb: 2 }}>29 Dec 2026: Revised implementation. Introduce access control to infobar generation.</Typography>
            <TextField
                label="Password" type="password" size="small" value={secret}
                onChange={event => setSecret(event.target.value)} fullWidth sx={{ mt: 2 }}
            />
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
                    <Select labelId="channel" label="Channel" value={channel} onChange={event => setChannel(event.target.value as Channel)}>
                        {channels.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
                    </Select>
                </FormControl>
            </Stack>
            <Button
                variant="contained" disabled={!secret || fetcher.state !== "idle"} sx={{ mt: 2 }}
                onClick={() => fetcher.submit(
                    { secret, ServiceNo: service, Direction: direction, Channel: channel }, { method: "post", action: "/api/infobar" }
                )}
            >
                {fetcher.state === "idle" ? "Generate infobar" : "Loading..."}
            </Button>
            {fetcher.state === "idle" && fetcher.data === "" && <Typography color="error" sx={{ pt: 2 }}>Invalid service.</Typography>}
            {fetcher.data === "Invalid password." && <Typography color="error" sx={{ pt: 2 }}>{fetcher.data}</Typography>}
            {fetcher.data && fetcher.data !== "Invalid password." && (
                <Paper variant="outlined" sx={{ mt: 3, p: 2 }}>
                    <Button startIcon={<ContentCopyIcon />} onClick={() => navigator.clipboard.writeText(fetcher.data!)} sx={{ m: 1 }}>Copy</Button>
                    <Button
                        startIcon={<DownloadIcon />} component="a"
                        href={`data:text/plain;charset=utf-8,${encodeURIComponent(fetcher.data)}`} download={`${service}.txt`} sx={{ m: 1 }}
                    >
                        Download
                    </Button>
                    <Box sx={{ fontFamily: "monospace", textAlign: "left", whiteSpace: "pre-wrap" }}>{fetcher.data}</Box>
                </Paper>
            )}
            <TableContainer sx={{ maxWidth: "100%", overflowX: "auto", mt: 4 }}>
                <Table size="small">
                    <TableHead>
                        <TableRow><TableCell>Data Source</TableCell><TableCell>Last Updated</TableCell><TableCell>Actions</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {sources.map(source => (
                            <TableRow key={source.key}>
                                <TableCell component="th" scope="row" sx={{ whiteSpace: "nowrap" }}>{source.name}</TableCell>
                                <TableCell sx={{ whiteSpace: "nowrap" }}>
                                    {updated[source.key] ? new Date(updated[source.key]).toLocaleString() : "Unknown"}
                                </TableCell>
                                <TableCell><UpdateButton source={source} secret={secret} /></TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </TableContainer>
        </Container>
    );
}
