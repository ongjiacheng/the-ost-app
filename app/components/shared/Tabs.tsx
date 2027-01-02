import { Button, ButtonGroup } from "@mui/material";

type Props<T extends string | number | boolean> = {
    ariaLabel: string; value: T; options: { value: T; label: React.ReactNode; ariaLabel?: string }[];
    onChange: (value: T) => void; compact?: boolean;
};

export default function Tabs<T extends string | number | boolean>({ ariaLabel, value, options, onChange, compact }: Props<T>) {
    return (
        <ButtonGroup
            variant="outlined" size="small" disableElevation aria-label={ariaLabel}
            sx={{ maxWidth: "100%", flexWrap: "wrap", justifyContent: "center" }}
        >
            {options.map(option => {
                const selected = option.value === value;
                return (
                    <Button
                        key={String(option.value)} variant={selected ? "contained" : "outlined"}
                        aria-label={option.ariaLabel} aria-pressed={selected} onClick={() => onChange(option.value)}
                        sx={{
                            textTransform: "none", color: selected ? undefined : "text.primary",
                            ...(compact && { py: 0, px: 0.75, minWidth: 0, typography: "caption" }),
                        }}
                    >
                        {option.label}
                    </Button>
                );
            })}
        </ButtonGroup>
    );
}
