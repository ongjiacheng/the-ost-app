import { useMemo, useState } from "react";
import { Container, Link, Paper, Table, TableBody, TableCell, TableRow, Typography } from "@mui/material";
import { buildBusBrowse } from "../../lib/bus";
import { serviceHref } from "../../lib/transport";
import { useBusIndexMap } from "../../maps/useBusMap";
import Tabs from "../shared/Tabs";
import { BrowseCategories } from "../shared/Browse";
import Header from "../shared/Header";
import MapView from "../shared/MapView";
import { Link as RouterLink, useLocation, useNavigate, useSearchParams } from "react-router";
import Section from "../shared/Section";
import type { loadBusIndex } from "../../server/services.server";

const views = [{ value: "operator", label: "Operator" }, { value: "type", label: "Type" }, { value: "package", label: "Package" }];

export default function BusIndex({ data }: { data: Awaited<ReturnType<typeof loadBusIndex>> }) {
    const [search, setSearch] = useState(""), [params, setParams] = useSearchParams(), location = useLocation(), navigate = useNavigate();
    const raw = params.get("view"), view = raw === "package" || raw === "operator" ? raw : "type";
    const { groups, group, rows } = useMemo(() => {
        try { return buildBusBrowse(view, decodeURIComponent(location.hash.replace(/^#/, "")), search); }
        catch { return buildBusBrowse(view, "", search); }
    }, [view, location.hash, search]);
    const change = (next: string) => setParams(prev => {
        const nextParams = new URLSearchParams(prev);
        nextParams.set("view", next);
        return nextParams;
    }, { preventScrollReset: true });
    const select = (name: string) => navigate({
        pathname: location.pathname, search: location.search, hash: name ? encodeURIComponent(`${view}-${name}`) : "",
    }, { preventScrollReset: true });
    const map = useBusIndexMap(data.stops);
    return (
        <Container sx={{ pb: 2 }}>
            <Header
                breadcrumbs={[{ label: "Home", to: "/" }, { label: "Bus" }]} title="Bus"
                description="Select a bus stop on the map for arrivals, or browse bus services below."
            />
            <Section title="Explore Bus Stops">
                <MapView ref={map} label="Explore bus stops" variant="overview" />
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
                                                <TableCell align="center" key={j} sx={{ typography: { xs: "caption", sm: "body2", md: "body1" } }}>
                                                    {col ? /\d/.test(col) ? (
                                                        <Link component={RouterLink} to={serviceHref({ mode: "bus", code: col })}>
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
