import { useState } from "react";
import { Button, Dialog, DialogActions, DialogContent, DialogTitle, Typography } from "@mui/material";
import { validUpload } from "../../../lib/beta/datacaller/sources";
import type { UploadConfig } from "../../../lib/datacaller/types";

type Props = { config: UploadConfig; disabled: boolean; close: () => void; run: (files: File[]) => void };

export default function UploadDialog({ config, disabled, close, run }: Props) {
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
