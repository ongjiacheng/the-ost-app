import { Box, Tooltip } from "@mui/material";

export default function CrowdIndicator({ level }: { level?: string }) {
    const count = ["Low", "Medium", "High"].indexOf(level ?? "") + 1;
    const label = count ? `${level} crowd` : "Crowd unavailable";
    return (
        <Tooltip title={label} describeChild>
            <Box
                component="span" role="img" aria-label={label} tabIndex={0}
                sx={{
                    display: "inline-flex", alignItems: "center", gap: 0.5, py: 0.5, verticalAlign: "middle", borderRadius: 0.5,
                    "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: 2 },
                }}
            >
                {[1, 2, 3].map(index => <Box
                    component="span" key={index} aria-hidden="true" sx={{
                        width: "0.5rem", height: "0.5rem", flexShrink: 0, borderRadius: "50%",
                        bgcolor: index > count ? "action.disabledBackground"
                            : count === 1 ? "success.main" : count === 2 ? "warning.main" : "error.main",
                    }}
                />)}
            </Box>
        </Tooltip>
    );
}
