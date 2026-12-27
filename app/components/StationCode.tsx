import Chip from "@mui/material/Chip";
import { Link } from "react-router";

import { lineMap, lines } from "../constants";

export default function StationCode({ code, large, to }: { code: string; large?: boolean; to?: string }) {
    const prefix = lines[code] ?? code.slice(0, 2);
    return <Chip {...(to ? { clickable: true, component: Link, to } : { component: "span" as const })}
        size={large ? "medium" : "small"} label={code.replace(/^([A-Z]{2})(?=\d)/, "$1 ")} sx={{
            width: "3.75em", height: large ? "2em" : "1.5em", flexShrink: 0,
            borderRadius: large ? "0.5em / 50%" : "0.375em / 50%",
            fontSize: large ? "1rem" : "0.9em", fontWeight: 700, verticalAlign: "middle",
            "& > .MuiChip-label": { px: "0.2em" },
            bgcolor: lineMap[prefix]?.light, color: ["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"
        }} />;
}
