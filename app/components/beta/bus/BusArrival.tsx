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
        <Stack sx={{ alignItems: "center", justifyContent: "center", gap: compact ? 0.5 : 0.75 }}>
            <Typography sx={{
                fontFamily: "monospace", fontSize: compact ? undefined : "1.2rem", whiteSpace: "pre",
                minWidth: compact ? "3.5rem" : undefined, textAlign: "center",
            }}>
                {formatBusArrival(Date.parse(bus.EstimatedArrival), time, index, count, schedule)}
            </Typography>
            {(!compact || bus.Type || load) && <Chip
                label={busTypeMap[bus.Type] ?? (bus.Type || "Bus")} size="small"
                sx={compact ? { width: "4rem", flexShrink: 0 } : undefined}
            />}
            <CrowdIndicator level={load?.label} />
        </Stack>
    );
}
