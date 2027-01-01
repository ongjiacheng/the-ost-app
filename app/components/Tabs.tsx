import Tab from "@mui/material/Tab";
import MuiTabs from "@mui/material/Tabs";
import type { SxProps, Theme } from "@mui/material/styles";

type Props<T extends string | number | boolean> = {
    ariaLabel: string; value: T; options: { value: T; label: React.ReactNode; ariaLabel?: string }[];
    onChange: (value: T) => void; sx?: SxProps<Theme>;
};

export default function Tabs<T extends string | number | boolean>({ ariaLabel, value, options, onChange, sx }: Props<T>) {
    return (
        <MuiTabs
            aria-label={ariaLabel}
            value={options.findIndex(option => option.value === value)}
            onChange={(_, next: number) => onChange(options[next].value)}
            sx={[
                {
                    border: 1, borderColor: "divider", borderRadius: "999px", p: 0.25, minHeight: 0, maxWidth: "100%",
                    "& .MuiTabs-list": { flexWrap: "wrap", justifyContent: "center" },
                    "& .MuiTabs-indicator": { display: "none" },
                    "& .MuiTab-root": {
                        minHeight: 0, minWidth: "calc(1.75em + 4px)", maxWidth: "none", textTransform: "none",
                        py: 0.25, px: 1, fontSize: { xs: "0.875rem", sm: "1rem" }, borderRadius: "999px",
                        color: "action.active", lineHeight: 1.75,
                        "&:hover": { backgroundColor: "action.hover" },
                        "&.Mui-focusVisible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
                        "&.Mui-selected": {
                            bgcolor: "primary.main", color: "primary.contrastText",
                            "&:hover": { bgcolor: "primary.main", backgroundImage: "linear-gradient(rgba(0,0,0,0.08),rgba(0,0,0,0.08))" },
                        },
                    },
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        >
            {options.map((option, index) => (
                <Tab key={String(option.value)} value={index} label={option.label} aria-label={option.ariaLabel} />
            ))}
        </MuiTabs>
    );
}
