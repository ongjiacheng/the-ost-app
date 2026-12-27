import Chip from "@mui/material/Chip";
import { Link } from "react-router";

export default function BusStopCode({ code, large, to }: { code: string; large?: boolean; to?: string }) {
    return <Chip {...(to ? { clickable: true, component: Link, to } : { component: "span" as const })}
        size={large ? "medium" : "small"} label={code} sx={{
            width: "3.75em", height: large ? "2em" : "1.5em", flexShrink: 0,
            borderRadius: 1,
            fontSize: large ? "1rem" : "0.9em", fontWeight: 700, verticalAlign: "middle",
            "& > .MuiChip-label": { px: "0.2em" },
            bgcolor: "#A1D242", color: "#222"
        }} />;
}
