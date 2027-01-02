import { Container, Link, Paper, Table, TableBody, TableCell, TableRow, Typography } from "@mui/material";
import { useBusBrowse } from "../../../hooks/beta/useBus";
import { serviceHref } from "../../../lib/transport";
import { useBusIndexMap } from "../../../maps/beta/useBusIndexMap";
import Tabs from "../../Tabs";
import { BrowseCategories } from "../shared/Browse";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { PageLink as RouterLink } from "../shared/PageLink";
import Section from "../shared/Section";
import type { loadBusIndex } from "../../../server/beta/services.server";

const views = [{ value: "type", label: "Type" }, { value: "operator", label: "Operator" }, { value: "package", label: "Package" }];

export default function BusIndex({ data }: { data: Awaited<ReturnType<typeof loadBusIndex>> }) {
    const { search, setSearch, view, groups, group, rows, change, select } = useBusBrowse();
    const { container } = useBusIndexMap({ stops: data.stops });
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus" }]} title="Bus"
                description="Select a bus stop on the map for arrivals, or browse bus services below."
            />
            <Section title="Explore Bus Stops">
                <MapView containerRef={container} ariaLabel="Explore bus stops" overview />
            </Section>
            <Section title="Bus Services" sx={{ mt: 3 }} action={
                <Tabs ariaLabel="Group bus services by" value={view} options={views} onChange={change} />
            }>
                <BrowseCategories
                    label={views.find(item => item.value === view)!.label} value={group}
                    search={search} placeholder="Search bus services" onSearch={setSearch} onChange={select} disabled={Boolean(search.trim())}
                    options={[{ value: "", label: "All" }, ...groups.map(item => ({ value: item.name, label: item.name }))]}
                >
                    {search.trim() && (
                        <Typography sx={{ textAlign: "left", mb: 2 }} color="text.secondary" role="status">
                            Showing all matching services.
                        </Typography>
                    )}
                    {!rows.length && <Typography role="status" sx={{ py: 3 }}>No matching services.</Typography>}
                    {rows.map(item => (
                        <Section key={item.name} sx={{ mt: 3 }} level="h3"
                            title={!group || search.trim() ? `${item.name}${view === "package" ? " Bus Package" : ""}` : undefined}>
                            {item.operator && item.depot && <Typography color="text.secondary" sx={{ mb: 1, textAlign: "left" }}>
                                Operated by {item.operator} from {item.depot} Bus Depot
                            </Typography>}
                            <Paper variant="outlined" sx={{ borderRadius: 2, overflowX: "auto" }}>
                                <Table><TableBody>
                                    {item.services.map((row, i) => (
                                        <TableRow key={i}>
                                            {row.map((col, j) => (
                                                <TableCell align="center" key={j} sx={{ fontSize: { xs: "0.8rem", sm: "0.9rem", md: "1rem" } }}>
                                                    {col ? /\d/.test(col) ? (
                                                        <Link component={RouterLink} to={serviceHref({ mode: "bus", code: col })} underline="hover">
                                                            {col}
                                                        </Link>
                                                    ) : col : ""}
                                                </TableCell>
                                            ))}
                                        </TableRow>
                                    ))}
                                </TableBody></Table>
                            </Paper>
                        </Section>
                    ))}
                </BrowseCategories>
            </Section>
        </Container>
    );
}
