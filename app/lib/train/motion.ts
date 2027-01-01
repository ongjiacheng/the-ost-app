const threshold = 20 / 3.6, slope = 0.036;
const profiles = new Map<string, ReturnType<typeof buildProfile>>();

function buildRamp(time: number, scale = 1) {
    const elapsed = time * scale;
    if (elapsed <= threshold) return { speed: elapsed, distance: elapsed ** 2 / (2 * scale) };
    const span = elapsed - threshold, exponent = slope * span;
    const speed = threshold - Math.expm1(-exponent) / slope;
    const distance = threshold ** 2 / 2 + threshold * span + (exponent + Math.expm1(-exponent)) / slope ** 2;
    return { speed, distance: distance / scale };
}

function buildProfile(distance: number, duration: number) {
    let scale = 1, ramp = duration / 2;
    if (2 * buildRamp(ramp).distance < distance) {
        let low = 1, high = 2;
        while (2 * buildRamp(ramp, high).distance < distance) high *= 2;
        for (let i = 0; i < 48; i++) {
            const middle = (low + high) / 2;
            if (2 * buildRamp(ramp, middle).distance < distance) low = middle; else high = middle;
        }
        scale = high;
    } else {
        let low = 0, high = ramp;
        for (let i = 0; i < 48; i++) {
            const middle = (low + high) / 2, sample = buildRamp(middle);
            if (2 * sample.distance + sample.speed * (duration - 2 * middle) < distance) low = middle; else high = middle;
        }
        ramp = (low + high) / 2;
    }
    const sample = buildRamp(ramp, scale);
    return { distance, duration, ramp, scale, speed: sample.speed, offset: sample.distance };
}

export function buildTrainMotion(distance: number, duration: number) {
    if (!Number.isFinite(distance) || !Number.isFinite(duration) || distance <= 0 || duration <= 0 || distance / duration >= threshold + 1 / slope) {
        throw new RangeError("Train motion requires positive distance and duration with average speed below 120 km/h");
    }
    const key = `${distance}:${duration}`, cached = profiles.get(key);
    if (cached) return cached;
    const profile = buildProfile(distance, duration);
    if (profiles.size >= 1024) profiles.delete(profiles.keys().next().value!);
    profiles.set(key, profile);
    return profile;
}

export function buildTrainDistance(profile: ReturnType<typeof buildTrainMotion>, time: number) {
    if (time <= 0) return 0;
    if (time >= profile.duration) return profile.distance;
    if (time < profile.ramp) return buildRamp(time, profile.scale).distance;
    if (time > profile.duration - profile.ramp) return profile.distance - buildRamp(profile.duration - time, profile.scale).distance;
    return profile.offset + profile.speed * (time - profile.ramp);
}
