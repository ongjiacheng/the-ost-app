import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import { Link as RouterLink } from "react-router";

import type { Route } from "./+types/cycle";
import type { VideoType } from "../types";

export function meta() {
    return [{ title: "Cycle | One Stop Transport" }];
}

export async function loader() {
    const bikethrough = await fetch("https://storage.googleapis.com/the-ost-app/bikethrough.json")
        .then(response => response.json())
        .catch(error => {
            console.error("Failed to fetch park connector videos", error);
            throw error;
        }) as VideoType[];
    const cyclingTours = await fetch("https://storage.googleapis.com/the-ost-app/cycling_tours.json")
        .then(response => response.json())
        .catch(error => {
            console.error("Failed to fetch cycling tours", error);
            throw error;
        }) as VideoType[];
    return { bikethrough, cyclingTours };
}

export default function Cycle({
    loaderData: { bikethrough, cyclingTours }
}: Route.ComponentProps) {
    return (
        <Container>
            <Typography variant="h2">Cycle</Typography>
            <ParkConnectors videos={bikethrough} />
            <CyclingTowns videos={cyclingTours} />
        </Container>
    )
}

function ParkConnectors({ videos }: { videos: VideoType[] }) {
    const pcns = videos.flatMap(video => {
        const names = video.title.split(" & ");
        const shared = names.length > 1 && names[names.length - 1].endsWith(" Park Connectors");

        return names
            .filter(name => !["Bishan-to-City", "Queenstown-to-City", "Geylang-to-City"].includes(name))
            .map(name => ({
                name: shared ? `${name.replace(/ Park Connectors$/, "")} Park Connector` : name,
                video
            }));
    }).sort((a, b) => a.name.localeCompare(b.name));

    return (
        <Container>
            <Typography variant="h4">Park Connectors</Typography>
            <Container>
                <Table>
                    <TableHead>
                        <TableRow><TableCell>Name</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {pcns.map(({ name, video }) => (
                            <TableRow key={`${video.videoId}-${name}`}>
                                <TableCell>
                                    <Link component={RouterLink} to={`/pc/${encodeURIComponent(name.toLowerCase().replaceAll(" ", "-"))}`} underline="hover">
                                        {name}
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Container>
        </Container>
    )
}

function CyclingTowns({ videos }: { videos: VideoType[] }) {
    return (
        <Container>
            <Typography variant="h4">Cycling Towns</Typography>
            <Container>
                <Table>
                    <TableHead>
                        <TableRow><TableCell>Name</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                        {videos.map(video => (
                            <TableRow key={video.videoId}>
                                <TableCell>
                                    <Link href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`} underline="hover">
                                        {video.title}
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Container>
        </Container>
    )
}