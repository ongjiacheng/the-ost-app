import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";

import { lightTrainLines, trainThemeMap } from "../../lib/train";

export default function PlatformCaplet({ code, platform }: { code: string; platform: string }) {
    if (!platform) return "—";
    const prefix = code.slice(0, 2);
    return (
        <Stack component="span" direction="row" sx={{ justifyContent: "center", flexWrap: "wrap", gap: "0.25em" }}>
            {platform.split("/").map(letter => (
                <Chip
                    key={letter} component="span" size="small" label={letter.trim()}
                    sx={{
                        fontSize: "1em", width: "1.75em", height: "1.75em", borderRadius: "50%", "& .MuiChip-label": { px: 0 },
                        bgcolor: trainThemeMap[prefix]?.light, color: lightTrainLines.has(prefix) ? "#222" : "#FFF",
                    }}
                />
            ))}
        </Stack>
    );
}
