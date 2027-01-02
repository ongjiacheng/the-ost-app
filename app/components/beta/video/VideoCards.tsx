import type { SxProps, Theme } from "@mui/material/styles";
import BrowseCard from "../browse/BrowseCard";
import BrowseGrid from "../browse/BrowseGrid";
import Section from "../layout/Section";
import CapletText from "../caplet/CapletText";
import type { Video } from "../../../lib/video";

type Props = { title: string; ariaLabel: string; videos: Video[]; stations?: boolean; sx?: SxProps<Theme> };

export default function VideoCards({ title, ariaLabel, videos, stations, sx }: Props) {
    return (
        <Section title={title} sx={sx}>
            <BrowseGrid label={ariaLabel} empty={!videos.length} message="No videos available.">
                {videos.map(video => <BrowseCard
                    key={video.videoId} title={<CapletText text={video.title} stations={stations} />}
                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(video.videoId)}`}
                />)}
            </BrowseGrid>
        </Section>
    );
}
