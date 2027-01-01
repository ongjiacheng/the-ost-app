const BETA = 0.25;
export const FALLBACK = 15;
export const WAIT = 45;
export function logit(items: { time: number; freq: number }[]) {
    const best = Math.min(...items.map(c => (c.freq > 0 ? c.time : Infinity)));
    const weights = items.map(c => (c.freq > 0 ? Math.exp(-BETA * (c.time - best)) : 0));
    const total = weights.reduce((a, b) => a + b, 0);
    return total > 0 ? weights.map(w => w / total) : items.map(() => 0);
}
