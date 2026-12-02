import Container from "@mui/material/Container";
import Link from "@mui/material/Link";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";

import type { Route } from "./+types/walk";
import type { VideoType } from "../types";

export function meta() {
    return [{ title: "Walk | One Stop Transport" }];
}

export async function loader() {
    const walkingTours = await fetch("https://storage.googleapis.com/the-ost-app/walking_tours.json")
        .then(response => response.json())
        .catch(error => {
            console.error("Failed to fetch walking tours", error);
            throw error;
        }) as VideoType[];
    return { walkingTours };
}

export default function Walk({
    loaderData: { walkingTours }
}: Route.ComponentProps) {
    return (
        <Container>
            <Typography variant="h2">Walk</Typography>
            <WalkingTransfers videos={walkingTours} />
        </Container>
    )
}

function WalkingTransfers({ videos }: { videos: VideoType[] }) {
    return (
        <Container>
            <Typography variant="h4">Walking Transfers</Typography>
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