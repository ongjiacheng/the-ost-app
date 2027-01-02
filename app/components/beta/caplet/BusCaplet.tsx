import { getContrastRatio } from "@mui/material/styles";
import { busThemeMap, getBusOperator } from "../../../lib/beta/bus/catalog";
import Caplet from "./Caplet";

type Props = { code: string; operator?: string; large?: boolean; to?: string };

export default function BusCaplet({ code, operator, large, to }: Props) {
    return (
        <Caplet label={code} large={large} to={to} borderRadius={1} sx={theme => {
            const color = busThemeMap[getBusOperator(code, operator) ?? ""]?.light ?? theme.palette.primary.main;
            return {
                bgcolor: color, color: getContrastRatio(color, theme.palette.common.white) >= 4.5 ? theme.palette.common.white : "#000",
            };
        }} />
    );
}
