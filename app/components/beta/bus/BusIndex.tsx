import { Container, Typography } from "@mui/material";
import { useBusBrowse } from "../../../hooks/beta/useBusBrowse";
import BrowseCategories from "../browse/BrowseCategories";
import Header from "../layout/Header";
import Section from "../layout/Section";
import Tabs from "../../Tabs";
import BusTable from "./BusTable";
import BusIndexMap from "./BusIndexMap";
import type { loadBusIndex } from "../../../server/beta/services.server";

const views = [{ value: "type", label: "Type / Number" }, { value: "package", label: "Package / Operator" }];

export default function BusIndex({ data }: { data: Awaited<ReturnType<typeof loadBusIndex>> }) {
    const { search, setSearch, view, operator, groups, group, rows, change, select } = useBusBrowse();
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus" }]} title="Bus"
                description="Select a bus stop on the map for arrivals, or browse bus services below."
            />
            <Section title="Explore Bus Stops"><BusIndexMap stops={data.stops} /></Section>
            <Section title="Bus Services" sx={{ mt: 3 }} action={
                <Tabs ariaLabel="Group bus services by" value={view} options={views} onChange={change} />
            }>
                <BrowseCategories
                    label={view === "package" ? "Package" : "Service type"} value={group}
                    search={search} placeholder="Search all bus services" onSearch={setSearch} onChange={select} disabled={Boolean(search.trim())}
                    options={[
                        { value: "", label: view === "package" ? "All Packages" : "All Service Types" },
                        ...groups.map(item => ({ value: item.name, label: item.name })),
                    ]}
                >
                    {(search.trim() || operator && view === "package") && (
                        <Typography sx={{ textAlign: "left", mb: 2 }} color="text.secondary" role="status">
                            {search.trim() ? "Showing matching services across all categories and operators." : `Packages operated by ${operator}.`}
                        </Typography>
                    )}
                    {!rows.length && <Typography role="status" sx={{ py: 3 }}>No matching bus services.</Typography>}
                    {rows.map(item => (
                        <Section key={item.name} sx={{ mt: 3 }} level="h3"
                            title={!group || search.trim() ? `${item.name}${view === "package" ? " Bus Package" : ""}` : undefined}>
                            {"operator" in item && <Typography color="text.secondary" sx={{ mb: 1, textAlign: "left" }}>
                                Operated by {item.operator} from {item.depot} Bus Depot
                            </Typography>}
                            <BusTable table={item.services} />
                        </Section>
                    ))}
                </BrowseCategories>
            </Section>
        </Container>
    );
}
