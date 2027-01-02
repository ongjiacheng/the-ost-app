import Chip from "@mui/material/Chip";
import { trainLines } from "../../../lib/train/catalog";
import { serviceHref } from "../../../lib/transport";
import { useStationMap, type StationMapOptions } from "../../../maps/beta/useStationMap";
import { StationCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import NodePage from "../node/NodePage";
import StationTimings from "./StationTimings";
import type { loadStation } from "../../../server/beta/nodes.server";

function StationMap(props: StationMapOptions) {
    const { container } = useStationMap(props), { station } = props;
    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms `
        + station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    return <MapView
        containerRef={container} ariaLabel={label} unavailable={!station.coordinates} fill
        volume={props.volume} onFlow={props.onFlow} onClear={props.onClose}
    />;
}

export default function StationPage({ data }: { data: Awaited<ReturnType<typeof loadStation>> }) {
    const { station, network, now, stops, stations, nearby, tracks, trips } = data;
    const lrt = station.lines.every(line => line.endsWith("LRT"));
    return (
        <NodePage
            mode="train" node={{ code: station.codes[0], codes: station.codes.join(" "), name: station.name, coordinates: station.coordinates }}
            map={props => <StationMap station={station} network={network} tracks={tracks} trips={trips} {...props} />}
            timings={<StationTimings station={station} trips={trips} now={now} />}
            tabs={[
                {
                    label: "Nearby Stops", heading: "Bus Stop", ariaLabel: "Nearby bus stops", kind: "stop", rows: stops,
                    serviceHref: (code, row) => serviceHref({ mode: "bus", code }, row.code),
                },
                {
                    label: "Nearby Stations", heading: "Train Station", ariaLabel: "Nearby train stations", rows: nearby, walking: true,
                    serviceHref: code => serviceHref({ mode: "bus", code }),
                },
                {
                    label: "Bus to Stations", heading: "Train Station", ariaLabel: "Train stations reachable by bus", rows: stations,
                    serviceHref: code => serviceHref({ mode: "bus", code }),
                },
            ]}
            header={
                <Header
                    breadcrumbs={[{ label: "Home", to: "/" }, { label: lrt ? "LRT" : "MRT", to: lrt ? "/lrt" : "/mrt" }, { label: station.name }]}
                    title={station.name} badge={<StationCaplet
                        code={station.codes.join(" ")} large
                        to={code => {
                            const line = station.lines.find(id => trainLines[id].prefixes.includes(code.slice(0, 2)));
                            return line ? serviceHref({ mode: "train", code: line }) : undefined;
                        }}
                    />}
                >
                    {[station.chinese, station.malay, station.tamil].map(name => name && <Chip key={name} label={name} />)}
                </Header>
            }
        />
    );
}
