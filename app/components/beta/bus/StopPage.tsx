import Chip from "@mui/material/Chip";
import { useNodeDetails } from "../../../hooks/beta/useNode";
import { useBusArrivals } from "../../../hooks/useBusArrivals";
import { nodeHref, serviceHref } from "../../../lib/transport";
import { useStopMap } from "../../../maps/beta/useStopMap";
import { ExitCaplet, StationCaplet, StopCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import { PageLink as RouterLink } from "../shared/PageLink";
import NodePage from "../shared/NodePage";
import StopTimings from "./StopTimings";
import type { loadStop } from "../../../server/beta/nodes.server";

export default function StopPage({ data }: { data: Awaited<ReturnType<typeof loadStop>> }) {
    const { stop, network, now, nearby, roads, stations } = data;
    const live = useBusArrivals(stop.code), services = live === undefined ? undefined : live?.Services ?? [];
    const details = useNodeDetails("bus", stop);
    const map = useStopMap({ stop, network, services, volume: details.volume, focus: details.focus });
    const href = (code: string) =>
        serviceHref({ mode: "bus", code }, stop.code, (stop.schedules?.[code]?.findIndex(row => !row.hidden) ?? -1) + 1);
    return (
        <NodePage
            details={details} map={map} label={`Map of bus stop ${stop.code} ${stop.name}`}
            timings={<StopTimings stop={stop} now={now} services={services} />}
            tabs={[
                { title: "Bus to Stations", heading: "Train Station", label: "Train stations reachable by bus", rows: stations, href },
                { title: "Bus to Roads", heading: "Road", label: "Roads reachable by bus", rows: roads, href },
            ]}
            header={
                <Header
                    breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus", to: "/bus" }, { label: `Stop ${stop.code}` }]}
                    badge={<StopCaplet code={stop.code} large />} title={stop.name}
                >
                    {stop.road && <Chip label={stop.road} />}
                    {nearby.flatMap(row => row.exits.map(exit => (
                        <Chip
                            key={row.code + exit} clickable component={RouterLink} to={nodeHref("station", row.name)}
                            label={<><StationCaplet code={row.code} />{row.name} Exit <ExitCaplet exit={exit} /></>}
                            slotProps={{ label: { sx: { display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", whiteSpace: "normal" } } }}
                            sx={{ height: "auto", minHeight: "2rem" }}
                        />
                    )))}
                </Header>
            }
        />
    );
}
