import type { ReactNode } from "react";
import { Box, Container } from "@mui/material";
import Tabs from "../../Tabs";
import Section from "./Section";
import type { Mode, View } from "../../../lib/transport";

type Props = {
    mode: Mode; header: ReactNode; map: ReactNode; details?: ReactNode;
    title: string; view: View; onChange: (view: View) => void; children: ReactNode;
};

export default function ServicePage({ mode, header, map, details, title, view, onChange, children }: Props) {
    return (
        <Container sx={{ pb: 2, textAlign: "left" }}>
            {header}
            {map}
            {details && <Box sx={{ my: 3 }}>{details}</Box>}
            <Section title={title} sx={{ mt: 3 }} action={
                <Tabs<View>
                    ariaLabel={`${title} view`} value={view} onChange={onChange}
                    options={[
                        { value: "info", label: mode === "bus" ? "Route Information" : "Station List" },
                        { value: "volume", label: "Passenger Volume" },
                    ]}
                />
            }>
                {children}
            </Section>
        </Container>
    );
}
