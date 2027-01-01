import Chip from "@mui/material/Chip";
import { trainLines } from "../../lib/train/catalog";
import { serviceHref } from "../../lib/transport";
import Header from "../layout/Header";
import StationCaplet from "../caplet/StationCaplet";
import NodePage from "../node/NodePage";
import StationMap from "./StationMap";
import StationTimings from "./StationTimings";
import type { loadStation } from "../../server/nodes.server";

export default function StationPage({ data }: { data: Awaited<ReturnType<typeof loadStation>> }) {
    const { station, network, now, stops, stations, tracks, trips } = data;
    const lrt = station.lines.every(line => line.endsWith("LRT"));
    return (
        <NodePage
            mode="train" node={{ code: station.codes[0], codes: station.codes.join(" "), name: station.name, coordinates: station.coordinates }}
            map={props => <StationMap station={station} network={network} tracks={tracks} trips={trips} {...props} />}
            timings={<StationTimings station={station} trips={trips} now={now} />}
            tabs={[
                {
                    label: "To Bus Stops", heading: "Bus Stop", ariaLabel: "Nearby bus stops", kind: "stop", rows: stops,
                    serviceHref: (code, row) => serviceHref({ mode: "bus", code }, row.code),
                },
                {
                    label: "To Train Stations", heading: "Train Station", ariaLabel: "Index To Stations", rows: stations,
                    serviceHref: code => serviceHref({ mode: "bus", code }),
                },
            ]}
            header={
                <Header
                    breadcrumbs={[{ label: "Home", to: "/" }, { label: lrt ? "LRT" : "MRT", to: lrt ? "/lrt" : "/mrt" }, { label: station.name }]}
                    title={station.name}
                >
                    <StationCaplet
                        code={station.codes.join(" ")} large
                        to={code => {
                            const line = station.lines.find(id => trainLines[id].prefixes.includes(code.slice(0, 2)));
                            return line ? serviceHref({ mode: "train", code: line }) : undefined;
                        }}
                    />
                    {[station.chinese, station.malay, station.tamil].map(
                        name => name && <Chip key={name} label={name} sx={{ borderRadius: 1, fontSize: "1rem" }} />
                    )}
                </Header>
            }
        />
    );
}
