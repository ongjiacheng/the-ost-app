import Link from "@mui/material/Link";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableRow from "@mui/material/TableRow";
import Typography from "@mui/material/Typography";
import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";

import StationCaplet from "./StationCaplet";
import { lineMap } from "../constants";

import type { SxProps, Theme } from "@mui/material/styles";
import type { VideoType } from "../types";

export type VideoTableProps = {
    title: string;
    ariaLabel: string;
    videos: VideoType[];
    sx?: SxProps<Theme>;
};

export default function VideoTable({ title, ariaLabel, videos, sx }: VideoTableProps) {
    return (
        <Stack component="section" sx={[{ textAlign: "left" }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>
                {title}
            </Typography>
            <Paper variant="outlined" sx={{ borderRadius: 2, overflow: "hidden" }}>
                <Table aria-label={ariaLabel}>
                    <TableBody>
                        {videos.map(video => (
                            <TableRow key={video.videoId} hover>
                                <TableCell sx={{ p: 0 }}>
                                    <Link
                                        href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}
                                        underline="none"
                                        sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", px: 2, py: 1 }}
                                    >
                                        <Typography component="span" variant="inherit">
                                            {video.title.split(/\b([A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g).map((text, index) =>
                                                index % 2 && lineMap[text.slice(0, 2)]
                                                    ? <StationCaplet key={index} code={text} />
                                                    : text
                                            )}
                                        </Typography>
                                        <ArrowOutwardIcon fontSize="small" aria-hidden="true" />
                                    </Link>
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </Paper>
        </Stack>
    );
}
