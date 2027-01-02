import Tab from "@mui/material/Tab";
import MuiTabs from "@mui/material/Tabs";
import type { SxProps, Theme } from "@mui/material/styles";

type Props<T extends string | number | boolean> = {
    ariaLabel: string; value: T; options: { value: T; label: React.ReactNode; ariaLabel?: string }[];
    onChange: (value: T) => void; compact?: boolean; sx?: SxProps<Theme>;
};

export default function Tabs<T extends string | number | boolean>({ ariaLabel, value, options, onChange, compact, sx }: Props<T>) {
    return (
        <MuiTabs
            aria-label={ariaLabel}
            value={options.findIndex(option => option.value === value)}
            onChange={(_, next: number) => onChange(options[next].value)}
            slotProps={{
                indicator: { sx: { display: "none" } },
                list: { sx: { flexWrap: "wrap", justifyContent: "center" } },
            }}
            sx={[
                { border: 1, borderColor: "divider", borderRadius: 2, p: 0.25, minHeight: 0, maxWidth: "100%" },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {options.map((option, index) => (
                <Tab
                    key={String(option.value)} value={index} label={option.label} aria-label={option.ariaLabel}
                    sx={{
                        minHeight: 0, minWidth: compact ? "auto" : "2em", maxWidth: "none", textTransform: "none",
                        py: compact ? 0 : 0.25, px: compact ? 0.5 : 1,
                        typography: compact ? "caption" : { xs: "body2", sm: "body1" }, lineHeight: 1.75, borderRadius: 1.5,
                        color: "action.active",
                        "&:hover": { bgcolor: "action.hover" },
                        "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
                        "&.Mui-selected": { bgcolor: "primary.main", color: "common.white", "&:hover": { bgcolor: "primary.dark" } },
                    }}
                />
            ))}
        </MuiTabs>
    );
}
