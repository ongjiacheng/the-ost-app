import ArrowOutwardIcon from "@mui/icons-material/ArrowOutward";
import { Link, Paper, Stack, Table, TableBody, TableCell, TableRow, Typography } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import CapletText from "../caplet/CapletText";
import type { Video } from "../../lib/video";

type Props = { title: string; ariaLabel: string; videos: Video[]; sx?: SxProps<Theme>; };

export default function VideoTable({ title, ariaLabel, videos, sx }: Props) {
    return (
        <Stack component="section" sx={[{ textAlign: "left" }, ...(Array.isArray(sx) ? sx : sx ? [sx] : [])]}>
            <Typography component="h2" variant="h5" sx={{ mb: 1, textAlign: "center" }}>{title}</Typography>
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
                                        <Typography component="span" variant="inherit"><CapletText text={video.title} /></Typography>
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
