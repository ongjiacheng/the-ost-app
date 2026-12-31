import Train from "../components/train/Train";
import type { Route } from "./+types/lrt";

export { clientLoader, loader } from "./train_.$train";

export function meta() {
    return [{ title: "LRT Stations | One Stop Transport" }];
}

export default function LRT({ loaderData }: Route.ComponentProps) {
    return <Train mode="lrt" mapData={loaderData} />;
}
