import { Box, Chip, Stack, Typography } from "@mui/material";
import { busLoadMap, busTypeMap } from "../../../lib/beta/bus/catalog";
import { formatBusArrival } from "../../../lib/beta/bus/timings";
import CrowdIndicator from "../caplet/CrowdIndicator";
import type { BusArrival as Arrival } from "../../../lib/bus/types";

type Props = {
    bus: Arrival["Services"][number]["NextBus"]; time: number; index: number; count: number;
    schedule?: Parameters<typeof formatBusArrival>[4]; compact?: boolean;
};

export default function BusArrival({ bus, time, index, count, schedule, compact }: Props) {
    const load = busLoadMap[bus.Load];
    return (
        <Stack direction={compact ? { xs: "column", sm: "row" } : "column"} sx={{
            alignItems: "center", justifyContent: "center", flexWrap: "wrap", gap: compact ? 0.5 : 0.75,
        }}>
            <Typography sx={{
                fontFamily: "monospace", fontSize: compact ? undefined : "1.2rem", whiteSpace: "pre",
                minWidth: compact ? "3.5rem" : undefined, textAlign: "center",
            }}>
                {formatBusArrival(Date.parse(bus.EstimatedArrival), time, index, count, schedule)}
            </Typography>
            {(!compact || bus.Type || load) && <Chip
                label={busTypeMap[bus.Type] ?? (bus.Type || "Bus")} size="small" color={compact ? load?.color ?? "default" : "default"}
                sx={compact ? { width: "4rem", flexShrink: 0 } : undefined}
            />}
            <Box sx={{ width: "100%", textAlign: "center" }}><CrowdIndicator level={load?.label} /></Box>
        </Stack>
    );
}
