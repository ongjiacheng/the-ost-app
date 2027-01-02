import { useMemo } from "react";
import Chip from "@mui/material/Chip";
import { useNodeDetails } from "../../hooks/useNode";
import { useTrainRealtime } from "../../hooks/useTrain";
import { buildRealtimeStation, buildTrainAlerts, trainLines } from "../../lib/train";
import { serviceHref } from "../../lib/transport";
import { useStationMap } from "../../maps/useTrainMap";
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
    const feed = useTrainRealtime(station.lines);
    const state = useMemo(() => buildRealtimeStation(station.timings, trips, feed), [station.timings, trips, feed]);
    const alerts = useMemo(() => buildTrainAlerts(feed?.alerts ?? [], station.lines, station.codes), [feed, station.lines, station.codes]);
    const map = useStationMap({
        station, network, tracks, runs: state.runs, suspended: state.suspended, volume: details.volume, focus: details.focus,
    });
    const label = `Map of ${station.codes.join(" ")} ${station.name}, platforms `
        + station.platformGroups.flatMap(group => group.labels.map(item => item.label)).join(", ");
    return (
        <NodePage
            details={details} map={map} label={label}
            timings={<StationTimings
                station={{ ...station, timings: state.timings }} trips={state.trips} alerts={alerts} now={now}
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
