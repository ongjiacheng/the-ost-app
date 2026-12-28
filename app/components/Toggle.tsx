import { useTheme } from "@mui/material/styles";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";

import type { SxProps, Theme } from "@mui/material/styles";

export type ToggleOption<T extends string | number | boolean> = {
    value: T;
    label: React.ReactNode;
    activeColor?: string;
    activeTextColor?: string;
};

export type ToggleProps<T extends string | number | boolean> = {
    ariaLabel: string;
    value: T | null;
    options: ToggleOption<T>[];
    onChange: (value: T) => void;
    sx?: SxProps<Theme>;
};

export default function Toggle<T extends string | number | boolean>({
    ariaLabel,
    value,
    options,
    onChange,
    sx,
}: ToggleProps<T>) {
    const { palette } = useTheme();
    return (
        <ToggleButtonGroup
            aria-label={ariaLabel}
            value={value}
            size="small"
            exclusive
            sx={[
                {
                    border: 1,
                    borderColor: "divider",
                    borderRadius: 6,
                    p: 0.25,
                    flexWrap: "wrap",
                    justifyContent: "center",
                },
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
            onChange={(_, next: T | null) => {
                if (next !== null) onChange(next);
            }}
        >
            {options.map(option => {
                const selected = option.value === value;
                return (
                    <ToggleButton
                        key={String(option.value)}
                        value={option.value}
                        sx={{ py: 0.25, px: 1 }}
                        style={{
                            border: 0,
                            borderRadius: 20,
                            backgroundColor: selected ? (option.activeColor ?? palette.primary.main) : undefined,
                            color: selected ? option.activeTextColor : undefined,
                        }}
                    >
                        {option.label}
                    </ToggleButton>
                );
            })}
        </ToggleButtonGroup>
    );
}
