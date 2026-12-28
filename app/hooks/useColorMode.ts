import { useColorScheme } from "@mui/material/styles";

export function useColorMode(): "light" | "dark" | undefined {
    const { mode, systemMode } = useColorScheme();
    return mode === "system" ? systemMode : mode;
}
