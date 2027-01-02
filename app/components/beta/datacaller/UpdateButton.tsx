import { useState } from "react";
import { Button, Stack, Typography } from "@mui/material";
import { useUpdate } from "../../../hooks/beta/useUpdate";
import UploadDialog from "./UploadDialog";
import type { Source } from "../../../lib/beta/datacaller/sources";

export default function UpdateButton({ source, secret }: { source: Source; secret: string }) {
    const { running, status, failed, run } = useUpdate(source.key, secret);
    const [open, setOpen] = useState(false);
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
            {upload && open && (
                <UploadDialog config={upload} disabled={!secret || running} close={() => setOpen(false)} run={run} />
            )}
        </Stack>
    );
}
