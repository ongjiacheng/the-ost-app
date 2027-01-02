import { useState } from "react";
import { useFetcher } from "react-router";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import { Box, Button, FormControl, InputLabel, MenuItem, Paper, Select, Stack, TextField, Typography } from "@mui/material";
import { channels, type Channel } from "../../../lib/beta/datacaller/sources";

export default function InfobarForm({ secret }: { secret: string }) {
    const fetcher = useFetcher<string>();
    const [service, setService] = useState(""), [direction, setDirection] = useState("1"), [channel, setChannel] = useState<Channel>("TE");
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
            {(fetcher.state === "idle" && fetcher.data === "") && <Typography color="error" sx={{ pt: 2 }}>Invalid service.</Typography>}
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
        </>
    );
}
