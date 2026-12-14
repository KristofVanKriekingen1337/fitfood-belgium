import { backend, result } from "@/shared/backend";
import type { Profile } from "@/features/account/api";
import type { AvatarName } from "@/shared/ui";

type Member = {
  user_id: string;
  username: string;
  display_name: string;
  avatar: AvatarName;
};
export type TrainerListing = Member & {
  biography: string;
  specialties: string;
  website_url: string | null;
};
export type Relationship = {
  id: string;
  trainer_id: string;
  trainee_id: string;
  status: "pending" | "accepted" | "rejected" | "disconnected" | "cancelled";
  username: string;
  display_name: string;
  avatar: AvatarName;
  updated_at: string;
};
export type RosterTrainee = Pick<
  Relationship,
  "id" | "username" | "display_name" | "avatar"
>;
export type PrivateNote = {
  id: string;
  relationship_id: string;
  author_id: string;
  body: string;
  edited_at?: string | null;
  created_at: string;
};
export type Notification = {
  id: string;
  owner_id: string;
  related_id: string | null;
  coaching_video_id: string | null;
  created_at: string;
  read_at: string | null;
  event:
    | "requested"
    | "accepted"
    | "rejected"
    | "disconnected"
    | "cancelled"
    | "trainer_approved"
    | "trainer_rejected"
    | "trainer_revoked"
    | "trainer_applied"
    | "program_assigned"
    | "trainer_diary_changed"
    | "trainer_targets_changed"
    | "coaching_video_requested"
    | "coaching_video_replied";
};

export async function directory(search: string, offset: number) {
  return (
    (await result(
      backend().rpc("trainer_directory", {
        p_search: search,
        p_offset: offset,
      }),
    )) ?? []
  );
}

export async function connections() {
  return (await result(backend().rpc("coaching_connections"))) ?? [];
}

export const rosterPageSize = 25;

export async function myTrainees(search: string, offset: number) {
  return (
    (await result(
      backend().rpc("my_trainees", { p_search: search, p_offset: offset }),
    )) ?? []
  );
}

export function requestCoaching(id: string) {
  return result(backend().rpc("request_coaching", { p_trainer: id }));
}

export function changeCoaching(
  id: string,
  status: Exclude<Relationship["status"], "pending">,
) {
  return result(
    backend().rpc("change_coaching", { p_relation: id, p_status: status }),
  );
}

export async function coachingProfile(id: string) {
  const rows = await result(
    backend().rpc("coaching_profile", { p_relation: id }),
  );
  return rows?.[0] ?? null;
}

export function assignProgram(relation: string, program: string) {
  return result(
    backend().rpc("assign_program", {
      p_relation: relation,
      p_program: program,
    }),
  );
}

export async function coachingNotes(id: string) {
  return (
    (await result(
      backend()
        .from("private_coaching_notes")
        .select("*")
        .eq("relationship_id", id)
        .order("created_at", { ascending: false })
        .limit(50),
    )) ?? []
  );
}

export function saveNote(id: string, body: string, note?: string) {
  const table = backend().from("private_coaching_notes");
  return result(
    note
      ? table.update({ body }).eq("id", note).eq("relationship_id", id)
      : table.insert({ relationship_id: id, body }),
  );
}

export function removeNote(id: string) {
  return result(backend().from("private_coaching_notes").delete().eq("id", id));
}

const groups = {
  messages: ["coaching_video_requested", "coaching_video_replied"],
  coaching: [
    "accepted",
    "disconnected",
    "program_assigned",
    "trainer_diary_changed",
    "trainer_targets_changed",
  ],
  requests: ["requested", "rejected", "cancelled"],
  system: [
    "trainer_applied",
    "trainer_approved",
    "trainer_rejected",
    "trainer_revoked",
  ],
} satisfies Record<string, Notification["event"][]>;

export type InboxFilter = "all" | keyof typeof groups;

export async function notificationCounts(id: string) {
  const counts = await Promise.all(
    Object.entries(groups).map(async ([group, events]) => {
      const { count, error } = await backend()
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", id)
        .in("event", events);
      if (error) throw error;
      return [group, count ?? 0] as const;
    }),
  );
  return Object.fromEntries([
    ...counts,
    ["all", counts.reduce((sum, [, count]) => sum + count, 0)],
  ]);
}

export async function notifications(
  id: string,
  offset: number,
  filter: InboxFilter,
) {
  const query = backend()
    .from("notifications")
    .select(
      "*, coaching_videos(relationship_id, trainer_relationships(trainee_id))",
    )
    .eq("owner_id", id)
    .order("created_at", { ascending: false })
    .order("id")
    .range(offset, offset + 24);
  if (filter !== "all") query.in("event", groups[filter]);
  return (await result(query)) ?? [];
}

export async function unreadCount(id: string) {
  const { count, error } = await backend()
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", id)
    .is("read_at", null);
  if (error) throw error;
  return count ?? 0;
}

export function markNotification(id: string, notification?: string) {
  const change = backend()
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .is("read_at", null)
    .eq("owner_id", id);
  return result(notification ? change.eq("id", notification) : change);
}

export function deleteNotification(notification: string) {
  return result(
    backend().from("notifications").delete().eq("id", notification),
  );
}

export type CoachingMember = Profile;
