import { field } from "@google-cloud/firestore/pipelines";

import { db } from "../server/firestore";

import type { VolumeMapType } from "../types";
import type { Route } from "./+types/api.od-volume";

type ODVolumeType = {
    p: string;
    o: string;
    d: string;
    wd: number[];
    we: number[];
};

export async function loader({ request }: Route.LoaderArgs) {
    const { searchParams } = new URL(request.url);
    const origin = searchParams.getAll("Origin");
    const destination = searchParams.getAll("Destination");
    const period = searchParams.get("Period") as string;

    return (await db.pipeline()
        .collection("pv_bus")
        .where(field("o").equalAny(origin))
        .where(field("d").equalAny(destination))
        .where(field("p").equal(period))
        .execute()).results
        .map(doc => doc.data() as ODVolumeType)
        .reduce((acc: VolumeMapType, pair) => {
            acc[pair.o] = acc[pair.o] || {};
            acc[pair.o][pair.d] = {
                wd: pair.wd,
                we: pair.we,
            };
            return acc;
        }, {});
}
