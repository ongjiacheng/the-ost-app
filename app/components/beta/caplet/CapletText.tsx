import { Fragment } from "react";
import { buildWalkingText, trainThemeMap } from "../../../lib/beta/train/catalog";
import StationCaplet from "./StationCaplet";

export default function CapletText({ text, stations }: { text: string; stations?: boolean }) {
    return (
        <>
            {(stations ? buildWalkingText(text) : [{ text }]).map((row, index) => <Fragment key={index}>
                {"code" in row && row.code && <><StationCaplet code={row.code} />{" "}</>}
                {row.text.split(/\b([A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g).map((part, i) =>
                    i % 2 && trainThemeMap[part.slice(0, 2)] ? <StationCaplet key={i} code={part} /> : part
                )}
            </Fragment>)}
        </>
    );
}
