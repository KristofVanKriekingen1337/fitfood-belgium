import { backend, result } from "@/shared/backend";
import { youtubeVideoId } from "./feedback-model";
import type { coachingInfoSchema, videoSchema } from "./feedback-model";
import type { z } from "zod";

export type CoachingInfoFields = z.infer<typeof coachingInfoSchema>;
export type CoachingInfo = CoachingInfoFields & { owner_id: string };
export type VideoInput = z.infer<typeof videoSchema>;
export type CoachingVideo = {
  id: string;
  relationship_id: string;
  youtube_id: string;
  author_id: string | null;
  title: string;
  message_id: number | null;
  recorded_on: string;
  caption: string;
  created_at: string;
};
export type VideoReply = {
  id: string;
  video_id: string;
  author_id: string;
  body: string;
  created_at: string;
};

export const feedbackPageSize = 20;

export function getCoachingInfo(owner: string) {
  return result(
    backend()
      .from("trainee_coaching_info")
      .select("*")
      .eq("owner_id", owner)
      .maybeSingle(),
  );
}

export function saveCoachingInfo(owner: string, fields: CoachingInfoFields) {
  return result(
    backend()
      .from("trainee_coaching_info")
      .upsert({ owner_id: owner, ...fields }),
  );
}

export async function getCoachingInfoShares() {
  return (
    (await result(
      backend().from("trainee_coaching_info_shares").select("relationship_id"),
    )) ?? []
  );
}

export function changeCoachingInfoShare(
  relationship: string,
  sharing: boolean,
) {
  const table = backend().from("trainee_coaching_info_shares");
  return result(
    sharing
      ? table.upsert(
          { relationship_id: relationship },
          { ignoreDuplicates: true },
        )
      : table.delete().eq("relationship_id", relationship),
  );
}

export async function getCoachingVideos(
  actor: string,
  relationship: string,
  selected: string,
  offset: number,
) {
  const query = backend()
    .from("coaching_videos")
    .select("*, trainer_relationships!inner(trainee_id, status)");
  const scoped = relationship
    ? query.eq("relationship_id", relationship)
    : query.eq("trainer_relationships.trainee_id", actor);
  if (selected) return (await result(scoped.eq("id", selected))) ?? [];
  return (
    (await result(
      scoped
        .order("recorded_on", { ascending: false })
        .order("created_at", { ascending: false })
        .order("id")
        .range(offset, offset + feedbackPageSize),
    )) ?? []
  );
}

export function shareCoachingVideo(input: VideoInput, clientId: string) {
  const { url, ...entry } = input;
  const youtubeId = youtubeVideoId(url);
  if (!youtubeId) throw new Error("Invalid YouTube video URL");
  return result(
    backend().rpc("send_coaching_message", {
      p_relation: entry.relationship_id,
      p_client: clientId,
      p_body: entry.caption || "https://youtu.be/" + youtubeId,
      p_videos: [youtubeId],
      p_title: entry.title,
      p_recorded: entry.recorded_on,
    }),
  );
}

export function removeCoachingVideo(video: string) {
  return result(backend().from("coaching_videos").delete().eq("id", video));
}

export async function getVideoReplies(video: string, offset: number) {
  return (
    (await result(
      backend()
        .from("coaching_video_comments")
        .select("*")
        .eq("video_id", video)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(offset, offset + feedbackPageSize),
    )) ?? []
  );
}

export function sendVideoReply(video: string, body: string) {
  return result(
    backend().from("coaching_video_comments").insert({ video_id: video, body }),
  );
}
