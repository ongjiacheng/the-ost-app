import { Box, Typography } from "@mui/material";
import { formatSearchDistance, type SearchOption as Option } from "../../../lib/beta/search";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import BusCaplet from "../caplet/BusCaplet";

export default function SearchOption({ option: { label, to, meters } }: { option: Option }) {
    const Code = /^\/(station|train)\//.test(to) ? StationCaplet : to.startsWith("/bus/") ? BusCaplet : StopCaplet;
    const codes = to.startsWith("/pc/")
        ? []
        : to.startsWith("/station/")
            ? label.match(/^(?:[A-Z]{2}\d*[A-Z]?\s+)+/)?.[0].trim().split(/\s+/) ?? []
            : [label.split(" ")[0]];
    return (
        <>
            {codes.map(code => <Code key={code} code={code} />)}
            <Box component="span" sx={{ ml: codes.length ? 0.5 : 0 }}>{label.slice(codes.join(" ").length).trim()}</Box>
            {meters !== undefined && (
                <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: "auto", whiteSpace: "nowrap" }}>
                    {formatSearchDistance(meters)}
                </Typography>
            )}
        </>
    );
}
