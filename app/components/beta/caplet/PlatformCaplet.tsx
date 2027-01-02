import Stack from "@mui/material/Stack";
import { lightTrainLines, trainThemeMap } from "../../../lib/beta/train/catalog";
import Caplet from "./Caplet";

export default function PlatformCaplet({ code, platform }: { code: string; platform: string }) {
    if (!platform) return "—";
    const prefix = code.slice(0, 2);
    return (
        <Stack component="span" direction="row" sx={{ justifyContent: "center", flexWrap: "wrap", gap: "0.25em" }}>
            {platform.split("/").map(letter => (
                <Caplet
                    key={letter} compact label={letter.trim()} borderRadius="50%"
                    bgcolor={trainThemeMap[prefix]?.light} color={lightTrainLines.has(prefix) ? "common.black" : "common.white"}
                />
            ))}
        </Stack>
    );
}
