import { Alert, AlertTitle, Stack } from "@mui/material";
import { StationCaplet } from "../shared/Caplet";
import type { TrainAlert } from "../../../lib/train/types";

const labels: Record<string, string> = {
    NO_SERVICE: "No train service", REDUCED_SERVICE: "Reduced service", SIGNIFICANT_DELAYS: "Significant delays",
    DETOUR: "Service detour", MODIFIED_SERVICE: "Modified service",
};

export default function TrainAlerts({ alerts }: { alerts: TrainAlert[] }) {
    if (!alerts.length) return null;
    return (
        <Stack spacing={1} sx={{ mb: 2 }}>
            {alerts.map(alert => (
                <Alert key={alert.id} severity={alert.effect === "NO_SERVICE" ? "error" : "warning"} sx={{ textAlign: "left" }}>
                    <AlertTitle sx={{ display: "flex", alignItems: "center", flexWrap: "wrap", gap: 0.75 }}>
                        {alert.lines.map(line => <StationCaplet key={line} code={line} />)}
                        {labels[alert.effect] ?? "Service alert"}
                    </AlertTitle>
                    {alert.text}
                </Alert>
            ))}
        </Stack>
    );
}
