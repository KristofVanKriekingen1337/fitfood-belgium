import { z } from "zod";

export const coachingInfoSchema = z.object({
  allergies: z.string().trim().max(1000),
  notes: z.string().trim().max(3000),
});

export function youtubeVideoId(value: string) {
  let url: URL;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    return null;

  let id: string | null = null;
  if (url.hostname === "youtu.be") {
    id = /^\/([^/]+)\/?$/.exec(url.pathname)?.[1] ?? null;
  } else if (
    ["youtube.com", "www.youtube.com", "m.youtube.com"].includes(url.hostname)
  ) {
    id =
      url.pathname === "/watch"
        ? url.searchParams.get("v")
        : (/^\/(?:shorts|live|embed)\/([^/]+)\/?$/.exec(url.pathname)?.[1] ??
          null);
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

export const videoSchema = z.object({
  relationship_id: z.uuid(),
  url: z
    .string()
    .max(500)
    .refine((value) => youtubeVideoId(value) !== null),
  recorded_on: z.iso.date().refine((value) => value >= "0001-01-01"),
  caption: z.string().trim().max(2000),
});

export const replySchema = z.object({
  body: z.string().trim().min(1).max(2000),
});
