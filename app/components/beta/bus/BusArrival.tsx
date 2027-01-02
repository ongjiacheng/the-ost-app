import { Chip, Stack, Typography } from "@mui/material";
import { busLoadMap, busTypeMap } from "../../../lib/bus/catalog";
import { formatBusArrival } from "../../../lib/bus/timings";
import CrowdIndicator from "../shared/CrowdIndicator";
import type { BusArrival as Arrival } from "../../../lib/bus/types";

type Props = {
    bus: Arrival["Services"][number]["NextBus"]; time: number; index: number; count: number;
    schedule?: Parameters<typeof formatBusArrival>[4]; compact?: boolean;
};

export default function BusArrival({ bus, time, index, count, schedule, compact }: Props) {
    const load = busLoadMap[bus.Load];
    return (
        <Stack spacing={compact ? 0.5 : 1} sx={{ alignItems: "center" }}>
            <Typography variant={compact ? "body2" : "h6"} sx={{
                fontFamily: "monospace", fontWeight: 400, whiteSpace: "pre", minWidth: compact ? "4rem" : undefined,
            }}>
                {formatBusArrival(Date.parse(bus.EstimatedArrival), time, index, count, schedule)}
            </Typography>
            {(!compact || bus.Type || load) && <Chip
                label={busTypeMap[bus.Type] ?? (bus.Type || "Bus")} size="small"
                sx={compact ? { width: "4rem" } : undefined}
            />}
            <CrowdIndicator level={load?.label} />
        </Stack>
    );
}
