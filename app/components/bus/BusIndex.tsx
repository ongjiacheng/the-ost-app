import { useNavigate, useSearchParams } from "react-router";
import DirectionsBusIcon from "@mui/icons-material/DirectionsBus";
import { Container, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import type { FeatureCollection, Point } from "geojson";
import { busPackage, busType } from "../../lib/bus/catalog";
import { nodeHref } from "../../lib/transport";
import MapView from "../../maps/MapView";
import { renderNodePopup } from "../../maps/popups";
import { useMapLibre } from "../../maps/useMapLibre";
import { useMapPopup } from "../../maps/useMapPopup";
import Header from "../layout/Header";
import Toggle from "../Toggle";
import BusTable from "./BusTable";
import type { loadBusIndex } from "../../server/services.server";

const views = [{ value: "type", label: "Type / Number" }, { value: "package", label: "Package / Operator" }];

export default function BusIndex({ data }: { data: Awaited<ReturnType<typeof loadBusIndex>> }) {
    const { stops } = data, [params, setParams] = useSearchParams();
    const view = params.get("view") === "package" ? "package" : "type", operator = params.get("operator");
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus" }]} title="Bus"
                icon={<DirectionsBusIcon aria-hidden="true" sx={{ fontSize: "0.8em" }} />}
                action={
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "center" }}>
                        <Typography>By</Typography>
                        <Toggle ariaLabel="Group bus services by" value={view} options={views} onChange={next => setParams({ view: next })} />
                    </Stack>
                }
            />
            <IndexMap stops={stops} />
            {view === "package" && busPackage.filter(pack => !operator || pack.operator === operator).map(pack => (
                <Stack component="section" key={pack.name} id={`package-${pack.name}`} sx={{ mt: 3 }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 0 }}>{pack.name} Bus Package</Typography>
                    <Typography color="text.secondary" sx={{ mb: 1 }}>Operated by {pack.operator} from {pack.depot} Bus Depot</Typography>
                    <BusTable table={pack.services} />
                </Stack>
            ))}
            {view === "type" && busType.map(type => (
                <Stack component="section" key={type.name} id={`type-${type.name}`} sx={{ mt: 3 }}>
                    <Typography component="h2" variant="h5" sx={{ mb: 1 }}>{type.name}</Typography>
                    <BusTable table={type.services} />
                </Stack>
            ))}
        </Container>
    );
}

function IndexMap({ stops }: { stops: FeatureCollection<Point, { code: string; name: string }> }) {
    const navigate = useNavigate(), { palette } = useTheme();
    const { container, map } = useMapLibre({
        dep: stops,
        onLoad: (map, mode) => {
            map.addSource("stops", { type: "geojson", data: stops, generateId: true });
            map.addLayer({
                id: "stops", type: "circle", source: "stops",
                paint: {
                    "circle-color": [
                        "case", ["boolean", ["feature-state", "hover"], false], palette.common[mode === "dark" ? "white" : "black"], "#A1D242",
                    ],
                    "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"],
                        10, ["case", ["boolean", ["feature-state", "hover"], false], 4, 2],
                        16, ["case", ["boolean", ["feature-state", "hover"], false], 9, 5],
                    ],
                },
            });
            map.addLayer({
                id: "stops-hit-area", type: "circle", source: "stops",
                paint: { "circle-radius": ["interpolate", ["exponential", Math.SQRT2], ["zoom"], 10, 6, 16, 12], "circle-opacity": 0 },
            });
        },
    });
    useMapPopup(map, true, {
        layers: ["stops-hit-area"], highlight: "stops-hit-area",
        render: (parts, { properties: props }) => {
            renderNodePopup(parts, "stop", props.code, props.name);
            return true;
        },
        click: hit => navigate(nodeHref("stop", hit.properties.code)),
    });
    return <MapView containerRef={container} />;
}
