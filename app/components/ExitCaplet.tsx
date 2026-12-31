import Chip from "@mui/material/Chip";
import Stack from "@mui/material/Stack";

export default function ExitCaplet({ exit }: { exit: string | string[] }) {
    const items = (Array.isArray(exit) ? exit : [exit]).flatMap(part => part.split("/")).map(part => part.trim()).filter(Boolean);
    if (!items.length) return null;
    return (
        <Stack component="span" direction="row" sx={{ display: "inline-flex", flexWrap: "wrap", gap: "0.25em", verticalAlign: "middle" }}>
            {items.map(item => (
                <Chip
                    key={item} component="span" size="small" label={item}
                    sx={{
                        fontSize: "1em", width: "1.75em", height: "1.75em", borderRadius: "0.25em",
                        "& .MuiChip-label": { px: 0 }, bgcolor: "#F8D45E", color: "#222",
                    }}
                />
            ))}
        </Stack>
    );
}
