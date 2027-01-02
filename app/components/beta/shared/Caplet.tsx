import type { ReactNode } from "react";
import { Fragment } from "react";
import { Box, Chip, Stack } from "@mui/material";
import type { SxProps, Theme } from "@mui/material/styles";
import { getBusOperator } from "../../../lib/beta/bus";
import { buildWalkingText } from "../../../lib/beta/train";
import { busThemeMap } from "../../../lib/bus/catalog";
import { describeCaplets, stopColors } from "../../../lib/caplet";
import { lightTrainLines, trainThemeMap } from "../../../lib/train/catalog";
import { PageLink as Link } from "./PageLink";

type Props = {
    label: ReactNode; large?: boolean; compact?: boolean; fit?: boolean; to?: string;
    bgcolor?: string; color?: string; borderRadius?: string | number; sx?: SxProps<Theme>;
};

export default function Caplet({ label, large, compact, fit, to, bgcolor, color, borderRadius, sx }: Props) {
    return (
        <Chip
            {...(to ? { clickable: true, component: Link, to } : { component: "span" as const })}
            size={large ? "medium" : "small"} label={label}
            sx={[
                theme => ({
                    width: fit ? "auto" : compact ? "1.75em" : "3.75em",
                    minWidth: fit ? "3.75em" : undefined,
                    height: compact ? "1.75em" : large ? "1.6em" : "1.5em",
                    flexShrink: 0,
                    borderRadius: typeof borderRadius === "number"
                        ? `${borderRadius * Number(theme.shape.borderRadius) / (theme.typography.htmlFontSize * (compact || large ? 1 : 0.9))}em`
                        : borderRadius ?? (large ? "0.5em / 50%" : "0.375em / 50%"),
                    fontSize: large ? "0.75em" : compact ? "1em" : "0.9em",
                    fontWeight: compact ? 400 : 700,
                    verticalAlign: "middle",
                    "& > .MuiChip-label": { px: compact ? 0 : fit ? "0.4em" : "0.2em" },
                    bgcolor, color,
                }),
                ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
            ]}
        />
    );
}

export function BusCaplet({ code, label = code, operator, large, fit, to }: {
    code: string; label?: ReactNode; operator?: string; large?: boolean; fit?: boolean; to?: string;
}) {
    const id = getBusOperator(code, operator);
    return <Caplet
        label={label} large={large} fit={fit} to={to} borderRadius={1}
        bgcolor={busThemeMap[id ?? ""]?.light ?? "primary.main"} color={id === "GAS" ? "common.black" : "common.white"}
    />;
}

export function StopCaplet({ code, large, to }: { code: string; large?: boolean; to?: string }) {
    return <Caplet label={code} large={large} to={to} borderRadius={1} {...stopColors} />;
}

export function StationCaplet({ code, large, to, vertical }: {
    code: string; large?: boolean; to?: string | ((code: string) => string | undefined); vertical?: boolean | "xs";
}) {
    const codes = describeCaplets(code, large, vertical === true), mobile = vertical === "xs";
    const items = codes.map(({ id, label, bgcolor, color, borderRadius }) => (
        <Caplet
            key={id} label={label} large={large} bgcolor={bgcolor} color={color} borderRadius={borderRadius}
            to={typeof to === "function" ? to(id) : to}
            sx={mobile ? { borderRadius: { xs: `${large ? "0.5em" : "0.375em"} / 50%`, sm: borderRadius } } : undefined}
        />
    ));
    if (items.length < 2) return items[0] ?? null;
    const gap = vertical === true ? "2px" : codes[0].joined ? "1px" : 0.5;
    return (
        <Box component="span" sx={{
            display: "inline-flex", flexDirection: mobile ? { xs: "column", sm: "row" } : vertical ? "column" : "row",
            alignItems: "center", gap: mobile ? { xs: "2px", sm: gap } : gap, verticalAlign: "middle",
        }}>
            {items}
        </Box>
    );
}

export function ExitCaplet({ exit }: { exit: string | string[] }) {
    const items = (Array.isArray(exit) ? exit : [exit]).flatMap(part => part.split("/")).map(part => part.trim()).filter(Boolean);
    if (!items.length) return null;
    return (
        <Stack component="span" direction="row" sx={{ display: "inline-flex", flexWrap: "wrap", gap: "0.25em", verticalAlign: "middle" }}>
            {items.map(item => (
                <Caplet key={item} compact label={item} borderRadius="0.25em" bgcolor="#F8D45E" color="common.black"
                    sx={{ width: "1.5em", height: "1.5em", fontWeight: 700 }} />
            ))}
        </Stack>
    );
}

export function PlatformCaplet({ code, platform }: { code: string; platform: string }) {
    if (!platform) return "—";
    const prefix = code.slice(0, 2);
    return (
        <Stack component="span" direction="row" sx={{ justifyContent: "center", flexWrap: "wrap", gap: "0.25em" }}>
            {platform.split("/").map(letter => (
                <Caplet
                    key={letter} compact label={letter.trim()} borderRadius="50%"
                    bgcolor={trainThemeMap[prefix]?.light} color={lightTrainLines.has(prefix) ? "common.black" : "common.white"}
                />
            ))}
        </Stack>
    );
}

export function CapletText({ text, stations }: { text: string; stations?: boolean }) {
    return (
        <>
            {(stations ? buildWalkingText(text) : [{ text }]).map((row, index) => <Fragment key={index}>
                {"code" in row && row.code && <><StationCaplet code={row.code} />{" "}</>}
                {row.text.split(/\b([A-Z]{2}\d+[A-Z]?|STC|PTC|CG)\b/g).map((part, i) =>
                    i % 2 && trainThemeMap[part.slice(0, 2)] ? <StationCaplet key={i} code={part} />
                        : stations ? part.split(/([→↔⇄⇔]|<->|->)\s*/g).map((chunk, j) =>
                            j % 2 ? <Fragment key={`${i}-${j}`}>{chunk}<br /></Fragment> : chunk
                        ) : part
                )}
            </Fragment>)}
        </>
    );
}
