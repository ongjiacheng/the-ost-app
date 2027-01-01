import type { Position } from "geojson";
import type { Flow, Mode } from "../transport";

export type VolumePeriods = Record<Mode, string[]>;
export type VolumeData = Record<string, Record<string, [number[], number[]]>>;

export type VolumeFilter = { weekday: boolean; day: boolean; hour: number; days: number };

export type VolumeNode = {
    id: string | number;
    code: string;
    codes?: string;
    name: string;
    coordinates: Position;
    boardings: number;
    alightings: number;
    value: number;
    share?: number;
    role?: "origin" | "dest";
};

export type VolumeSegment = VolumeArc & {
    forward: number;
    backward: number;
    pct?: number;
    fpct?: number;
    bpct?: number;
};

export type VolumeArc = {
    from: string;
    to: string;
    fromName: string;
    toName: string;
    coordinates: Position[];
    value: number;
};

export type VolumeMap = {
    mode: Mode;
    day: boolean;
    scale: number;
    percent?: boolean;
    selected: string | number | null;
    selectedNode?: VolumeNode;
    flow: Flow;
    nodes: VolumeNode[];
    segments: VolumeSegment[];
    arcs: VolumeArc[];
    maxNode: number;
    maxSegment: number;
    maxArc: number;
};

export type TrainNodeInput = { code: string; codes: string; name: string; coordinates: Position; lineCode: string };

export type VolumeMeta = { codes?: string; name: string; coordinates: Position };

export type NodeVolume = VolumeMap & { hourly: [number[], number[]] };

type Scope = { origins: string[]; dests: string[] };
export type NodeQuery = { mode: Mode; node: string[] };
export type BusQuery = Scope & { mode: "bus"; service: string; direction: number };
export type TrainQuery = Scope & { mode: "train"; line?: string };
export type VolumeQuery = NodeQuery | BusQuery | TrainQuery;

type Counts = Record<string, [number[], number[]]>;
export type VolumeResult<Q extends VolumeQuery = VolumeQuery> = { data: VolumeData } & (
    Q extends NodeQuery ? { nodes?: Record<string, VolumeMeta> }
        : Q extends BusQuery ? { capacity?: [number[], number[]]; weighted?: VolumeData }
            : { capacity?: Counts; segments?: Counts }
);
