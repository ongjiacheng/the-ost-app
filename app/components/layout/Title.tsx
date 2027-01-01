import Box from "@mui/material/Box";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import type { Mode } from "../../lib/transport";

export default function Title({ mode, code, name }: { mode: Mode; code: string; name: string }) {
    const Code = mode === "train" ? StationCaplet : StopCaplet;
    return (
        <>
            <title>{`${code} ${name} | One Stop Transport`}</title>
            <Box component="span" sx={{ display: "inline-flex", gap: 1, alignItems: "center", minWidth: 0 }}>
                <Box component="span" sx={{ display: "inline-flex", fontSize: "0.85em" }}><Code code={code} /></Box>
                <span>{name}</span>
            </Box>
        </>
    );
}
