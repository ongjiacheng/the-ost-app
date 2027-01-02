import type { Feature } from "geojson";
import type * as maplibre from "maplibre-gl";
import { describeCaplets, stopColors } from "../lib/caplet";
import { common } from "../lib/colors";
import { trainLines, trainThemeMap } from "../lib/train/catalog";
import type { NodeKind } from "../lib/transport";

export function addNodeSymbols(map: maplibre.Map, features: Feature[], key: NodeKind, fallback: string) {
    const ctx = new OffscreenCanvas(150, 60).getContext("2d")!;
    ctx.font = "700 40px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (const { properties } of features) {
        const code = properties?.[key];
        if (code == null || map.hasImage(`${key}-${code}`)) continue;
        const { label, bgcolor, color } = key === "stop" ? { label: String(code), ...stopColors } : describeCaplets(String(code))[0];
        ctx.clearRect(0, 0, 150, 60);
        ctx.beginPath();
        ctx.roundRect(0, 0, 150, 60, key === "stop" ? 16 : { x: 15, y: 30 });
        ctx.fillStyle = bgcolor ?? fallback;
        ctx.fill();
        ctx.fillStyle = color;
        ctx.fillText(label, 75, 30, 134);
        map.addImage(`${key}-${code}`, ctx.getImageData(0, 0, 150, 60), { pixelRatio: 4 });
    }
}

export function addBusSymbols(map: maplibre.Map, colors: string[], width = 48) {
    const ctx = new OffscreenCanvas(width, 32).getContext("2d")!;
    for (const color of colors) {
        if (map.hasImage(`bus-${color}`)) continue;
        ctx.clearRect(0, 0, width, 32);
        ctx.beginPath();
        ctx.roundRect(1, 1, width - 2, 30, 8);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = common.white;
        ctx.lineWidth = 2;
        ctx.stroke();
        map.addImage(`bus-${color}`, ctx.getImageData(0, 0, width, 32), { pixelRatio: 2 });
    }
}

export function addTrainSymbols(map: maplibre.Map, mode: "light" | "dark") {
    const ctx = new OffscreenCanvas(56, 56).getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 28, 28);
    ctx.strokeStyle = common.white;
    const half = 15 * Math.tan(20 * Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(half, 5);
    ctx.lineTo(-half, 5);
    ctx.closePath();
    for (const { prefixes: [code] } of Object.values(trainLines)) {
        if (map.hasImage(`train-${code}`)) continue;
        ctx.clearRect(-14, -14, 28, 28);
        ctx.fillStyle = trainThemeMap[code][mode];
        ctx.fill();
        ctx.stroke();
        map.addImage(`train-${code}`, ctx.getImageData(0, 0, 56, 56), { pixelRatio: 2 });
    }
}
