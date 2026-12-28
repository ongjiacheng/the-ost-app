import { lineMap, lines } from "../constants";
import Caplet from "./Caplet";

export default function StationCode({ code, large, to }: { code: string; large?: boolean; to?: string }) {
    const prefix = lines[code]?.prefixes[0] ?? code.slice(0, 2);
    return (
        <Caplet
            label={code.replace(/^([A-Z]{2})(?=\d)/, "$1 ")}
            large={large}
            to={to}
            bgcolor={lineMap[prefix]?.light}
            color={["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"}
        />
    );
}
