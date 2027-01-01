import Box from "@mui/material/Box";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import type { Mode } from "../../lib/transport";

export default function Title({ mode, code, name }: { mode: Mode; code: string; name: string }) {
    const Code = mode === "train" ? StationCaplet : StopCaplet;
    return (
        <>
            <title>{`${code} ${name} | One Stop Transport`}</title>
            <Box component="span" sx={{ display: "block", minWidth: 0 }}>
                <Box component="span" sx={{ display: "inline-flex", fontSize: "0.85em", mr: 1, verticalAlign: "middle" }}><Code code={code} /></Box>
                {name}
            </Box>
        </>
    );
}
