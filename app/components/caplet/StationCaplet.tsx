import Box from "@mui/material/Box";

import { lightTrainLines, separateStations, trainLines, trainThemeMap } from "../../lib/train";
import Caplet from "./Caplet";

export default function StationCaplet({ code, large, to, vertical }: {
    code: string; large?: boolean; to?: string | ((code: string) => string | undefined); vertical?: boolean;
}) {
    const codes = code.trim().split(/\s+/);
    const joined = !vertical && codes.length > 1 && !codes.every(id => separateStations.has(id));
    const radius = large ? "0.5em" : "0.375em";
    const render = (item: string, index: number) => {
        const prefix = trainLines[item]?.prefixes[0] ?? item.slice(0, 2);
        const shape = !joined ? undefined
            : index === 0 ? `${radius} 0 0 ${radius} / 50% 0 0 50%`
                : index === codes.length - 1 ? `0 ${radius} ${radius} 0 / 0 50% 50% 0` : 0;
        return (
            <Caplet
                key={item}
                label={item.replace(/^([A-Z]{2})(?=\d)/, "$1 ")}
                large={large}
                to={typeof to === "function" ? to(item) : to}
                bgcolor={trainThemeMap[prefix]?.light}
                color={lightTrainLines.has(prefix) ? "#222" : "#FFF"}
                borderRadius={shape}
            />
        );
    };
    if (codes.length === 1) return render(codes[0], 0);
    return (
        <Box
            component="span"
            sx={{
                display: "inline-flex", flexDirection: vertical ? "column" : "row",
                alignItems: "center", gap: vertical ? "2px" : joined ? "1px" : 0.5, verticalAlign: "middle",
            }}
        >
            {codes.map(render)}
        </Box>
    );
}
