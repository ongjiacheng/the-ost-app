import Train from "../components/train/Train";
import type { Route } from "./+types/mrt";

export { clientLoader, loader } from "./train_.$train";

export function meta() {
    return [{ title: "MRT Stations | One Stop Transport" }];
}

export default function MRT({ loaderData }: Route.ComponentProps) {
    return <Train mode="mrt" mapData={loaderData} />;
}
