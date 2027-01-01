import { validUpload, type Source } from "../lib/datacaller/sources";
import { streamJob } from "./jobs.server";
import { uploadVolumes } from "./pipelines/volume.server";
import { dropCache, type Bucket } from "./storage.server";

type Upload = Extract<Source, { upload: unknown }>;

export function runUpload(bucket: Bucket, { key, upload }: Upload, form: FormData) {
    const files = form.getAll("file").filter((item): item is File => item instanceof File);
    if (!validUpload(upload, files)) return new Response(upload.error, { status: 400 });
    if (key === "upload-pv") return streamJob(bucket, key, emit => uploadVolumes(bucket, files, emit));
    return streamJob(bucket, key, async emit => {
        const times = key === "upload-timecodes";
        let done = 0;
        emit(`Uploading (0/${files.length})...`);
        for (let i = 0; i < files.length; i += 50) {
            await Promise.all(files.slice(i, i + 50).map(async file => {
                const geo = file.name === "bikethrough.geojson";
                const target = times ? `timecodes/${file.name}` : geo ? file.name : `bikethrough/${file.name}`;
                await bucket.file(target).save(Buffer.from(await file.arrayBuffer()), {
                    gzip: true, resumable: false,
                    metadata: { ...(!times && { contentType: geo ? "application/geo+json" : "application/json" }), cacheControl: "no-cache" },
                });
                dropCache(target);
                emit(`Uploading (${++done}/${files.length})...`);
            }));
        }
        if (files.length === 1) return `Uploaded ${files[0].name}${times ? " to timecodes" : ""}.`;
        return `Uploaded ${files.length} ${times ? "timecode" : "bikethrough"} files.`;
    });
}
