import type { FeatureCollection } from "geojson";
import { buildPCIndex, pcHref } from "../../../lib/pc/catalog";
import BrowseCard from "../browse/BrowseCard";
import BrowseGrid from "../browse/BrowseGrid";
import Section from "../layout/Section";

export default function PCCards({ network }: { network: FeatureCollection }) {
    const rows = buildPCIndex(network);
    return (
        <Section title="Park Connectors" sx={{ mt: 3 }}>
            <BrowseGrid label="Park Connectors" empty={!rows.length} message="No Park Connectors available.">
                {rows.map(([id, name]) => <BrowseCard
                    key={id} title={name} to={pcHref(id)}
                />)}
            </BrowseGrid>
        </Section>
    );
}
