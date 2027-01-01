import { trainThemeMap } from "../../lib/train/catalog";
import StationCaplet from "./StationCaplet";

export default function CapletText({ text }: { text: string }) {
    return (
        <>
            {text.split(/\b([A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g).map((part, i) =>
                i % 2 && trainThemeMap[part.slice(0, 2)] ? <StationCaplet key={i} code={part} /> : part
            )}
        </>
    );
}
