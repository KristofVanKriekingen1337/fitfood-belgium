import { useQuery } from "@tanstack/react-query";
import { backend, result } from "@/shared/backend";
import { messageVideos } from "./feedback-model";

export async function chatPage(relationship: string, before: number | null) {
  let query = backend()
    .from("coaching_messages")
    .select(
      "id,author_id,created_at,read_at,body,coaching_videos(id,youtube_id,title)",
    )
    .eq("relationship_id", relationship)
    .order("id", { ascending: false })
    .limit(40);
  if (before !== null) query = query.lt("id", before);
  return (await result(query)) ?? [];
}

export function sendMessage(
  relationship: string,
  body: string,
  clientId: string,
) {
  const ids = messageVideos(body);
  const title = Array.from(body.replace(/https:\/\/\S+/gi, "").trim())
    .slice(0, 120)
    .join("");
  return result(
    backend().rpc("send_coaching_message", {
      p_relation: relationship,
      p_client: clientId,
      p_body: body,
      p_videos: ids,
      p_title: title,
    }),
  );
}

export function markMessagesRead(relationship: string, ids: number[]) {
  return result(
    backend().rpc("read_coaching_messages", {
      p_relation: relationship,
      p_ids: ids,
    }),
  );
}

export function useUnread(actor: string) {
  const query = useQuery({
    queryKey: ["unread-chat", actor],
    queryFn: async () =>
      (await result(backend().rpc("unread_coaching_messages"))) ?? [],
    refetchInterval: 10000,
    gcTime: 0,
  });
  return (relationship: string) =>
    query.data?.find((row) => row.relationship_id === relationship)?.unread ??
    0;
}

export function useCoachCards(actor: string, ids: string[]) {
  return useQuery({
    queryKey: ["coach-cards", actor, ids],
    queryFn: async () =>
      (await result(backend().rpc("coach_cards", { p_ids: ids }))) ?? [],
    enabled: ids.length > 0,
    gcTime: 0,
  });
}

export async function coachPrograms(owner: string, trainer: string) {
  return (
    (await result(
      backend()
        .from("training_programs")
        .select("id,name,description,templates")
        .eq("owner_id", owner)
        .eq("assigned_by", trainer)
        .is("archived_at", null)
        .order("assigned_at", { ascending: false })
        .limit(25),
    )) ?? []
  );
}
export async function recentVideos(relationship: string) {
  return (
    (await result(
      backend()
        .from("coaching_videos")
        .select("*")
        .eq("relationship_id", relationship)
        .order("created_at", { ascending: false })
        .limit(3),
    )) ?? []
  );
}
