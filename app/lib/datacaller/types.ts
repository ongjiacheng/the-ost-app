export type UploadConfig = { title: string; prompt: string; accept: string; pattern: RegExp; error: string };
export type UpdateSource = { key: string; name: string; label: string; upload?: UploadConfig };
export type UpdateEvent = { status?: string; done?: boolean; error?: string; download?: string };
export type Updates = Record<string, string>;
