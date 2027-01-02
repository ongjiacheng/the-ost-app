import Box from "@mui/material/Box";
import { describeCaplets } from "../../../lib/caplet";
import Caplet from "./Caplet";

export default function StationCaplet({ code, large, to, vertical }: {
    code: string; large?: boolean; to?: string | ((code: string) => string | undefined); vertical?: boolean;
}) {
    const codes = describeCaplets(code, large, vertical);
    const items = codes.map(({ id, label, bgcolor, color, borderRadius }) => (
        <Caplet
            key={id} label={label} large={large} bgcolor={bgcolor} color={color} borderRadius={borderRadius}
            to={typeof to === "function" ? to(id) : to}
        />
    ));
    if (items.length < 2) return items[0] ?? null;
    return (
        <Box
            component="span"
            sx={{
                display: "inline-flex", flexDirection: vertical ? "column" : "row",
                alignItems: "center", gap: vertical ? "2px" : codes[0].joined ? "1px" : 0.5, verticalAlign: "middle",
            }}
        >
            {items}
        </Box>
    );
}
