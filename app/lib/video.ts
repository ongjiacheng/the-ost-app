export type Video = { channelTitle: string; videoId: string; position: number; publishedAt: string; title: string; description?: string; };

export type Hyperlapse = Video & { Direction: number; ServiceNo: string; };

export type Timecode = { code: string; time: number[]; };

export type PlaybackStatus = "previous" | "current" | "next" | "later";
