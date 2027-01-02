import Typography from "@mui/material/Typography";
import { useTrainBrowse } from "../../../hooks/beta/useTrainBrowse";
import { useTrainService } from "../../../hooks/beta/useTrainService";
import { getTrainLine } from "../../../lib/beta/train/catalog";
import StationCaplet from "../caplet/StationCaplet";
import Header from "../layout/Header";
import Section from "../layout/Section";
import BrowseCategories from "../browse/BrowseCategories";
import ServicePage from "../service/ServicePage";
import TrainMap from "./TrainMap";
import TrainCards from "./TrainCards";
import TrainVolume from "./TrainVolume";
import type { loadTrain } from "../../../server/beta/services.server";

type Props = { mode: "mrt" | "lrt"; data: Awaited<ReturnType<typeof loadTrain>> };

export default function TrainPage({ mode, data }: Props) {
    const { line } = data, lrt = mode === "lrt", label = lrt ? "LRT" : "MRT", group = line ? getTrainLine(line) : undefined;
    const { search, setSearch, groups, scope, select } = useTrainBrowse(lrt, line);
    const { view, pick, volume, browsing, overlay, target, lock, change, setFrom, setTo } = useTrainService(data, scope);
    return (
        <ServicePage
            mode="train" view={view} onChange={change}
            map={<Section title={`Explore ${label} Stations`}>
                <TrainMap
                    {...browsing} scope={scope} volume={overlay} target={target} onSelect={volume.setSelected}
                    onFlow={volume.setFlow} lockFlow={lock}
                />
            </Section>}
            info={<BrowseCategories
                label={`${label} line`} value={line ?? "all"} search={search} placeholder="Search station names or codes"
                onSearch={setSearch} onChange={select} options={[
                    { value: "all", label: "All" },
                    ...scope.map(id => ({ value: id, label: getTrainLine(id)?.line ?? id })),
                ]}
            >
                {!groups.length && <Typography role="status" sx={{ py: 3 }}>No matching stations.</Typography>}
                {groups.map(item => (
                    <Section title={item.line} key={item.line} level="h3" sx={{ mt: 3 }}>
                        <TrainCards stations={item.stations} lrt={lrt} />
                    </Section>
                ))}
            </BrowseCategories>}
            volume={<TrainVolume from={pick.from} to={pick.to} state={volume} onFrom={setFrom} onTo={setTo} />}
        >
            <Header
                breadcrumbs={line
                    ? [{ label: "Home", to: "/" }, { label, to: lrt ? "/lrt" : "/mrt" }, { label: line }]
                    : [{ label: "Home", to: "/" }, { label }]}
                badge={line && <StationCaplet code={line} large />} title={group ? group.line.replace(lrt ? " Line" : " MRT", "") : label}
                description="Select a station on the map, follow scheduled train positions, or browse the station list below."
            />
        </ServicePage>
    );
}
