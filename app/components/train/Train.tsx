import { useNavigate } from "react-router";
import Container from "@mui/material/Container";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import SubwayIcon from "@mui/icons-material/Subway";
import TramIcon from "@mui/icons-material/Tram";

import stations from "../../assets/stations.json";
import { trainLines } from "../../lib/train";
import TrainMap from "./TrainMap";
import Header from "../Header";
import TrainTable from "./TrainTable";
import Toggle from "../Toggle";

import type { ComponentProps } from "react";

export type TrainProps = { mode: "mrt" | "lrt"; mapData: ComponentProps<typeof TrainMap>; };

export default function Train({ mode, mapData }: TrainProps) {
    const navigate = useNavigate();
    const lrt = mode === "lrt";
    const label = lrt ? "LRT" : "MRT";

    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label }]}
                title={label}
                icon={lrt
                    ? <TramIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />
                    : <SubwayIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
                action={
                    <Toggle
                        ariaLabel="Line"
                        value="all"
                        options={[
                            { value: "all", label: "All" },
                            ...Object.keys(trainLines).filter(id => id.endsWith("LRT") === lrt).map(id => ({ value: id, label: id })),
                        ]}
                        onChange={id => { if (id !== "all") navigate(`/train/${id.toLowerCase()}`); }}
                    />
                }
            />
            <TrainMap {...mapData} />
            {stations.filter(group => group.line.endsWith(` ${label} Line`)).map(group => (
                <Stack component="section" key={group.line} sx={{ mt: 3, textAlign: "left" }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{group.line}</Typography>
                    <TrainTable table={group.stations} lrt={lrt} />
                </Stack>
            ))}
        </Container>
    );
}
