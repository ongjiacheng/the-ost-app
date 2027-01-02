import type { ReactNode } from "react";
import { Box, Container } from "@mui/material";
import Tabs from "../../Tabs";
import MediaLayout from "../layout/MediaLayout";
import Section from "../layout/Section";
import type { Mode, View } from "../../../lib/transport";

type Props = {
    mode: Mode; view: View; onChange: (view: View) => void;
    children: ReactNode; map: ReactNode; media?: ReactNode; details?: ReactNode; info: ReactNode; volume: ReactNode;
};

export default function ServicePage({ mode, view, onChange, children, map, media, details, info, volume }: Props) {
    const bus = mode === "bus";
    return (
        <Container sx={{ pb: 2, textAlign: "left" }}>
            {children}
            {bus ? (
                <MediaLayout>
                    {map}
                    {view === "info" && media}
                </MediaLayout>
            ) : map}
            {details && <Box sx={{ my: 3 }}>{details}</Box>}
            <Section title={bus ? "Bus Stops" : "Stations"} sx={{ mt: 3 }} action={
                <Tabs<View>
                    ariaLabel={bus ? "Route view" : "Train view"} value={view} onChange={onChange}
                    options={[{ value: "info", label: bus ? "Route Information" : "Station List" }, { value: "volume", label: "Passenger Volume" }]}
                />
            }>
                {view === "info" ? info : volume}
            </Section>
        </Container>
    );
}
