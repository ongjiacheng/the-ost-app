import { useState } from "react";
import { Container, TextField, Typography } from "@mui/material";
import Header from "../layout/Header";
import InfobarForm from "./InfobarForm";
import UpdateTable from "./UpdateTable";
import type { Updates } from "../../../lib/datacaller/types";

export default function DataCallerPage({ updated }: { updated: Updates }) {
    const [secret, setSecret] = useState("");
    return (
        <Container>
            <Header breadcrumbs={[{ label: "Home", to: "/" }, { label: "DataCaller" }]} title="DataCaller 6.3" />
            <Typography sx={{ mb: 2 }}>29 Dec 2026: Revised implementation. Introduce access control to infobar generation.</Typography>
            <TextField
                label="Password" type="password" size="small" value={secret}
                onChange={event => setSecret(event.target.value)} fullWidth sx={{ mt: 2 }}
            />
            <InfobarForm secret={secret} />
            <UpdateTable secret={secret} updated={updated} />
        </Container>
    );
}
