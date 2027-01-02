import type { ReactNode } from "react";
import Stack from "@mui/material/Stack";

export default function MediaLayout({ children }: { children: ReactNode }) {
    return <Stack direction={{ xs: "column", md: "row" }} sx={{ gap: 2, mt: 2, "& > *": { flex: { md: 1 }, minWidth: 0 } }}>
        {children}
    </Stack>;
}
