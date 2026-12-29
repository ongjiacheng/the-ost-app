import { lineMap } from "../constants";

const base = "font-family:Inter,sans-serif;font-weight:700;display:inline-block;"
    + "width:3.75em;padding:0 0.2em;box-sizing:border-box;text-align:center;line-height:1.5";

export function createStopCaplet(code: string) {
    const caplet = document.createElement("strong");
    caplet.style.cssText = `${base};border-radius:4px;margin-right:4px;background:#A1D242;color:#222`;
    caplet.textContent = code;
    return caplet;
}

const separate = new Set(["BP6", "DT1", "NS21", "DT11", "EW2", "DT32"]);

export function createStationCaplet(codes: string) {
    const ids = codes.trim().split(/\s+/).filter(Boolean);
    const joined = ids.length > 1 && !ids.every(id => separate.has(id));
    return ids.map((id, i) => {
        const caplet = document.createElement("strong");
        caplet.textContent = id.replace(/^([A-Z]{2})(?=\d)/, "$1 ");
        const prefix = id.slice(0, 2);
        const radius = !joined ? "0.375em / 50%"
            : i === 0 ? "0.375em 0 0 0.375em / 50% 0 0 50%"
                : i === ids.length - 1 ? "0 0.375em 0.375em 0 / 0 50% 50% 0" : "0";
        if (lineMap[prefix]) caplet.style.cssText = [
            `${base};white-space:nowrap;border-radius:${radius};margin-right:${!joined || i === ids.length - 1 ? "4px" : "1px"}`,
            `background:${lineMap[prefix].light};color:${["CC", "CR", "CP"].includes(prefix) ? "#222" : "#FFF"}`,
        ].join(";");
        return caplet;
    });
}
