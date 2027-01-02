import { Box, Card, CardMedia } from "@mui/material";

type Props = {
    id: string; iframe: React.RefObject<HTMLIFrameElement | null>; title?: string; published?: string; start?: number; autoplay?: boolean;
};

export default function Video({ id, iframe, title, published, start = 0, autoplay = false }: Props) {
    const params = new URLSearchParams({
        rel: "0", playsinline: "1", enablejsapi: "1", mute: "1", cc_load_policy: "0", start: String(start), autoplay: autoplay ? "1" : "0",
    });
    return (
        <Card sx={{ flex: { md: 1 }, minWidth: 0, width: "100%", display: "flex", flexDirection: "column" }}>
            <CardMedia
                component="iframe"
                ref={iframe}
                title={title}
                src={`https://www.youtube.com/embed/${encodeURIComponent(id)}?${params}`}
                allow="autoplay; encrypted-media"
                sx={{ aspectRatio: "16 / 9", flex: { md: 1 }, border: 0 }}
                allowFullScreen
            />
            {published && Number.isFinite(Date.parse(published)) && (
                <Box sx={{ bgcolor: "action.selected", color: "text.secondary", textAlign: "center", p: 0.5 }}>
                    Video updated {new Date(published).toLocaleDateString("en-GB", {
                        day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Singapore",
                    })}
                </Box>
            )}
        </Card>
    );
}
