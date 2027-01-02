import Stack from "@mui/material/Stack";

import Caplet from "./Caplet";

export default function ExitCaplet({ exit }: { exit: string | string[] }) {
    const items = (Array.isArray(exit) ? exit : [exit]).flatMap(part => part.split("/")).map(part => part.trim()).filter(Boolean);
    if (!items.length) return null;
    return (
        <Stack component="span" direction="row" sx={{ display: "inline-flex", flexWrap: "wrap", gap: "0.25em", verticalAlign: "middle" }}>
            {items.map(item => (
                <Caplet key={item} compact label={item} borderRadius="0.25em" bgcolor="#F8D45E" color="common.black"
                    sx={{ width: "1.5em", height: "1.5em" }} />
            ))}
        </Stack>
    );
}
