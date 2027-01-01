import { Link as RouterLink } from "react-router";
import Chip from "@mui/material/Chip";
import { useBusArrivals } from "../../hooks/useBusArrivals";
import { nodeHref, serviceHref } from "../../lib/transport";
import Header from "../layout/Header";
import ExitCaplet from "../caplet/ExitCaplet";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import NodePage from "../node/NodePage";
import StopMap from "./StopMap";
import StopTimings from "./StopTimings";
import type { loadStop } from "../../server/nodes.server";

export default function StopPage({ data }: { data: Awaited<ReturnType<typeof loadStop>> }) {
    const { stop, network, now, nearby, roads, stations } = data;
    const live = useBusArrivals(stop.code);
    const services = live === undefined ? undefined : live?.Services ?? [];
    const href = (code: string) =>
        serviceHref({ mode: "bus", code }, stop.code, (stop.schedules?.[code]?.findIndex(row => !row.hidden) ?? -1) + 1);
    return (
        <NodePage
            mode="bus" node={stop}
            map={props => <StopMap stop={stop} network={network} services={services} {...props} />}
            timings={<StopTimings stop={stop} now={now} services={services} />}
            tabs={[
                { label: "To Train Stations", heading: "Train Station", ariaLabel: "Index To Stations", rows: stations, serviceHref: href },
                { label: "To Roads", heading: "Road", ariaLabel: "Index To Roads", rows: roads, serviceHref: href },
            ]}
            header={
                <Header breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: stop.code }]} title={stop.name}>
                    <StopCaplet code={stop.code} large />
                    {stop.road && <Chip label={stop.road} sx={{ borderRadius: 1, fontSize: "1rem" }} />}
                    {nearby.flatMap(row => row.exits.map(exit => (
                        <Chip
                            key={row.code + exit} clickable component={RouterLink} to={nodeHref("station", row.name)}
                            label={<><StationCaplet code={row.code} />{row.name} Exit <ExitCaplet exit={exit} /></>}
                            sx={{
                                borderRadius: 1, fontSize: "1rem", height: "auto", minHeight: 32,
                                "& > .MuiChip-label": { display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", whiteSpace: "normal" },
                            }}
                        />
                    )))}
                </Header>
            }
        />
    );
}
