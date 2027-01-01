export type PC = {
    id: string;
    title: string;
    video_id: string;
    published_at: string;
    routes: { names: string[]; sections: { bound: string; start: number; end: number; names: string[]; }[]; };
    direction: Array<{
        bound: string;
        next?: { id: string; bound: string; time: number; };
        tracks: { time: number; coordinate: [number, number]; }[];
    } & Record<"start" | "end", { road: string; pc: string; time: number; }>>;
    labels: { time: number; text: string; link: { id: string; time: number; } | null; }[];
};

export type PCDirection = PC["direction"][number];
export type PCPoint = PCDirection["tracks"][number];
export type PCState = { time?: number; autoplay?: boolean; position?: [number, number]; bound?: string };
export type PCLink = { bound: string; start: number; end: number; coordinates: [number, number][] };
export type PCCall = { time: number; entries: (PC["labels"][number] & { station?: string })[] };
