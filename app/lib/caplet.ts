import { lightTrainLines, separateStations, trainLines, trainThemeMap } from "./train/catalog";
import { common } from "./colors";

export const stopColors = { bgcolor: "#A1D242", color: common.black };

export function describeCaplets(code: string, large = false, vertical = false) {
    const ids = code.trim().split(/\s+/).filter(Boolean), joined = !vertical && ids.length > 1 && !ids.every(id => separateStations.has(id));
    const radius = large ? "0.5em" : "0.375em";
    return ids.map((id, i) => {
        const prefix = trainLines[id]?.prefixes[0] ?? id.slice(0, 2);
        const borderRadius = !joined ? `${radius} / 50%`
            : i === 0 ? `${radius} 0 0 ${radius} / 50% 0 0 50%`
                : i === ids.length - 1 ? `0 ${radius} ${radius} 0 / 0 50% 50% 0` : "0";
        return {
            id, joined, borderRadius, label: id.replace(/^([A-Z]{2})(?=\d)/, "$1 "),
            bgcolor: trainThemeMap[prefix]?.light, color: lightTrainLines.has(prefix) ? common.black : common.white,
        };
    });
}
