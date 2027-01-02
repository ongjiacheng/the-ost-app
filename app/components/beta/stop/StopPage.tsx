import { PageLink as RouterLink } from "../layout/PageLink";
import { Link, Stack, Typography } from "@mui/material";
import { useBusArrivals } from "../../../hooks/useBusArrivals";
import { nodeHref, serviceHref } from "../../../lib/transport";
import Header from "../layout/Header";
import ExitCaplet from "../caplet/ExitCaplet";
import StationCaplet from "../caplet/StationCaplet";
import StopCaplet from "../caplet/StopCaplet";
import NodePage from "../node/NodePage";
import StopMap from "./StopMap";
import StopTimings from "./StopTimings";
import type { loadStop } from "../../../server/beta/nodes.server";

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
                { label: "Train Stations", heading: "Train Station", ariaLabel: "Index to stations", rows: stations, serviceHref: href },
                { label: "Roads", heading: "Road", ariaLabel: "Index to roads", rows: roads, serviceHref: href },
            ]}
            header={
                <Header
                    breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: `Stop ${stop.code}` }]}
                    badge={<StopCaplet code={stop.code} large />} title={stop.name}
                >
                    <Stack sx={{ gap: 0.75, color: "text.secondary", alignItems: { xs: "center", md: "flex-start" } }}>
                        {stop.road && <Typography>{stop.road}</Typography>}
                        {nearby.flatMap(row => row.exits.map(exit => (
                            <Link
                                key={row.code + exit} component={RouterLink} to={nodeHref("station", row.name)} underline="hover"
                                sx={{ display: "inline-flex", alignItems: "center", gap: 0.5, flexWrap: "wrap" }}
                            >
                                <StationCaplet code={row.code} />{row.name} Exit <ExitCaplet exit={exit} />
                            </Link>
                        )))}
                    </Stack>
                </Header>
            }
        />
    );
}
