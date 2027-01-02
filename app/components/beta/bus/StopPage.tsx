import Chip from "@mui/material/Chip";
import { useBusArrivals } from "../../../hooks/useBusArrivals";
import { nodeHref, serviceHref } from "../../../lib/transport";
import { useStopMap, type StopMapOptions } from "../../../maps/beta/useStopMap";
import { ExitCaplet, StationCaplet, StopCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import { PageLink as RouterLink } from "../shared/PageLink";
import MapView from "../shared/MapView";
import NodePage from "../node/NodePage";
import StopTimings from "./StopTimings";
import type { loadStop } from "../../../server/beta/nodes.server";

function StopMap(props: StopMapOptions) {
    const { container } = useStopMap(props);
    return <MapView
        containerRef={container} unavailable={!props.stop.coordinates} fill
        volume={props.volume} onFlow={props.onFlow} onClear={props.onClose}
    />;
}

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
                    {stop.road && <Chip label={stop.road} />}
                    {nearby.flatMap(row => row.exits.map(exit => (
                        <Chip
                            key={row.code + exit} clickable component={RouterLink} to={nodeHref("station", row.name)}
                            label={<><StationCaplet code={row.code} />{row.name} Exit <ExitCaplet exit={exit} /></>}
                            sx={{
                                height: "auto", minHeight: 32,
                                "& > .MuiChip-label": { display: "flex", alignItems: "center", gap: 0.5, flexWrap: "wrap", whiteSpace: "normal" },
                            }}
                        />
                    )))}
                </Header>
            }
        />
    );
}
