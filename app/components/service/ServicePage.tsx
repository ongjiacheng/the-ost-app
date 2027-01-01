import type { ReactNode } from "react";
import { Box, Container, Stack } from "@mui/material";
import Toggle from "../Toggle";
import type { Mode, View } from "../../lib/transport";

type Props = {
    mode: Mode; view: View; onChange: (view: View) => void;
    children: ReactNode; map: ReactNode; media?: ReactNode; info: ReactNode; volume: ReactNode;
};

export default function ServicePage({ mode, view, onChange, children, map, media, info, volume }: Props) {
    const bus = mode === "bus", gap = bus ? 1 : 2;
    return (
        <Container sx={{ pb: 2, textAlign: bus ? { xs: "center", md: "left" } : undefined }}>
            {children}
            {bus ? (
                <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 1, mt: 1 }}>
                    {map}
                    {view === "info" && media}
                </Stack>
            ) : map}
            <Box sx={{ display: "flex", justifyContent: "center", my: gap }}>
                <Toggle<View>
                    ariaLabel={bus ? "Route view" : "Train view"} value={view} onChange={onChange}
                    options={[{ value: "info", label: bus ? "Route Information" : "Stations" }, { value: "volume", label: "Passenger Volume" }]}
                />
            </Box>
            {view === "info" ? info : volume}
        </Container>
    );
}
