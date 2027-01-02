import Chip from "@mui/material/Chip";
import { useNodeDetails } from "../../hooks/useNode";
import { useStationRealtime } from "../../hooks/useTrain";
import { trainLines } from "../../lib/train";
import { serviceHref } from "../../lib/transport";
import { useStationMap } from "../../maps/useStationMap";
import { StationCaplet } from "../shared/Caplet";
import Header from "../shared/Header";
import NodePage from "../shared/NodePage";
import StationTimings from "./StationTimings";
import type { loadStation } from "../../server/nodes.server";

export default function StationPage({ data }: { data: Awaited<ReturnType<typeof loadStation>> }) {
    const { station, network, now, stops, stations, nearby, tracks, trips } = data;
    const lrt = station.lines.every(line => line.endsWith("LRT"));
    const details = useNodeDetails("train", {
        code: station.codes[0], codes: station.codes.join(" "), name: station.name, coordinates: station.coordinates,
    });
    const realtime = useStationRealtime(station, trips);
    const map = useStationMap({
        station, network, tracks, runs: realtime.runs, suspended: realtime.suspended, volume: details.volume, focus: details.focus,
    });
    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms `
        + station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    return (
        <NodePage
            details={details} map={map} label={label}
            timings={<StationTimings
                station={{ ...station, timings: realtime.timings }} trips={realtime.trips} alerts={realtime.alerts} now={now}
            />}
            tabs={[
                {
                    title: "Nearby Stops", heading: "Bus Stop", label: "Nearby bus stops", kind: "stop", rows: stops,
                    href: (code, row) => serviceHref({ mode: "bus", code }, row.code),
                },
                { title: "Nearby Stations", heading: "Train Station", label: "Nearby train stations", rows: nearby, walking: true },
                { title: "Bus to Stations", heading: "Train Station", label: "Train stations reachable by bus", rows: stations },
            ]}
            header={
                <Header
                    breadcrumbs={[
                        { label: "Home", to: "/" },
                        { label: lrt ? "LRT" : "MRT", to: lrt ? "/train/lrt" : "/train/mrt" }, { label: station.name },
                    ]}
                    title={station.name}
                >
                    <StationCaplet
                        code={station.codes.join(" ")} large
                        to={code => {
                            const line = station.lines.find(id => trainLines[id].prefixes.includes(code.slice(0, 2)));
                            return line ? serviceHref({ mode: "train", code: line }) : undefined;
                        }}
                    />
                    {[station.chinese, station.malay, station.tamil].map(name => name && <Chip key={name} label={name} />)}
                </Header>
            }
        />
    );
}
