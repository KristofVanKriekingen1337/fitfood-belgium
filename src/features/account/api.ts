import { FunctionsHttpError } from "@supabase/supabase-js";
import { appearanceTheme } from "@/shared/appearance-theme";
import type { AppearanceTheme } from "@/shared/appearance-theme";
import { backend, result } from "@/shared/backend";
import type { Language } from "@/shared/i18n";
import type { OptionalMenuItem } from "@/shared/menu-items";
import type { AvatarName } from "@/shared/ui";

export async function deleteOwnAccount() {
  const client = backend();
  try {
    const response = await result(
      client.functions.invoke<{ outcome: string }>("delete-account", {
        body: { confirm: true },
      }),
    );
    if (response?.outcome !== "deleted")
      throw new Error("Unexpected deletion response");
  } catch (error) {
    if (error instanceof FunctionsHttpError) {
      const response = await error.context
        .clone()
        .json()
        .catch(() => null);
      if (
        response?.outcome === "reauthenticate" ||
        response?.outcome === "sign-in-required"
      ) {
        throw new Error("privacy.signInAgain", { cause: error });
      }
    }
    throw new Error("privacy.deletionError", { cause: error });
  }
  // The account is already deleted even if Auth cannot finish signing out.
  await client.auth.signOut({ scope: "local" }).catch(() => undefined);
}

export type Profile = {
  user_id: string;
  username: string;
  display_name: string;
  language: Language;
  timezone: string;
  units: "metric" | "imperial";
  avatar: AvatarName;
};
export type OwnProfile = Profile & { hidden_menu_items: OptionalMenuItem[] };

export type Account = {
  status:
    | "onboarding"
    | "active"
    | "suspended"
    | "banned"
    | "deletion_pending"
    | "unverified";
  trainer: boolean;
  admin: boolean;
};

export type ProfileValues = {
  username: string;
  displayName: string;
  language: Language;
  timezone: string;
  units: Profile["units"];
  avatar: AvatarName;
  adult: boolean;
};

export type ApplicationValues = {
  biography: string;
  specialties: string;
  qualifications: string;
  experience: string;
  motivation: string;
  website: string;
};

export type ReviewState = "pending" | "approved" | "rejected" | "revoked";
export const statusLabel: Record<ReviewState, string> = {
  pending: "account.trainerPending",
  approved: "account.trainerApproved",
  rejected: "account.trainerRejected",
  revoked: "account.trainerRevoked",
};
export type TrainerApplication = Omit<ApplicationValues, "website"> & {
  id: string;
  applicant_id: string;
  website_url: string | null;
  status: ReviewState;
  created_at: string;
};

export type AdminTrainerApplication = TrainerApplication & {
  applicant_username: string | null;
};

export type AdminMember = {
  user_id: string;
  username: string;
  display_name: string;
  status: "active" | "suspended" | "banned" | "deletion_pending";
};

export async function getAccount() {
  const rows = await result(backend().rpc("get_account"));
  return (
    rows?.[0] ??
    ({ status: "unverified", trainer: false, admin: false } satisfies Account)
  );
}

export function getProfile(id: string) {
  return result(
    backend()
      .from("profiles")
      .select(
        "user_id,username,display_name,avatar,language,timezone,units,hidden_menu_items",
      )
      .eq("user_id", id)
      .single(),
  );
}

export function saveProfile(values: ProfileValues, onboarding: boolean) {
  const parameters = {
    p_username: values.username,
    p_display_name: values.displayName,
    p_language: values.language,
    p_timezone: values.timezone,
    p_units: values.units,
    p_avatar: values.avatar,
  };
  return result(
    onboarding
      ? backend().rpc("complete_onboarding", {
          ...parameters,
          p_adult: values.adult,
        })
      : backend().rpc("update_profile", parameters),
  );
}

export function saveMenuPreferences(hidden: OptionalMenuItem[]) {
  return result(backend().rpc("save_hidden_menu_items", { p_hidden: hidden }));
}

export function saveAppearanceTheme(theme: AppearanceTheme) {
  return result(
    backend().auth.updateUser({
      // Keep the stored key so existing account selections still apply.
      data: { diary_theme: appearanceTheme.parse(theme) },
    }),
  );
}

export async function listApplications(offset: number, applicant: string) {
  const query = backend()
    .from("trainer_applications")
    .select(
      "id,applicant_id,biography,specialties,qualifications,experience,motivation,website_url,status,created_at",
    )
    .order("created_at", { ascending: false })
    .order("id")
    .eq("applicant_id", applicant)
    .range(offset, offset + 24);
  return (await result(query)) ?? [];
}

export async function listAdminApplications(offset: number) {
  return (
    (await result(
      backend().rpc("admin_trainer_applications", { p_offset: offset }),
    )) ?? []
  );
}

export function applyAsTrainer(values: ApplicationValues) {
  return result(
    backend().rpc("apply_as_trainer", {
      p_biography: values.biography,
      p_specialties: values.specialties,
      p_qualifications: values.qualifications,
      p_experience: values.experience,
      p_motivation: values.motivation,
      p_website_url: values.website,
    }),
  );
}

export function reviewApplication(
  id: string,
  decision: Exclude<ReviewState, "pending">,
  reason: string,
) {
  return result(
    backend().rpc("review_trainer", {
      p_application: id,
      p_decision: decision,
      p_reason: reason,
    }),
  );
}

export async function listMembers(search: string, offset: number) {
  return (
    (await result(
      backend().rpc("admin_members", { p_search: search, p_offset: offset }),
    )) ?? []
  );
}

export function modifyAccount(
  id: string,
  status: Exclude<AdminMember["status"], "deletion_pending">,
  reason: string,
) {
  return result(
    backend().rpc("moderate_account", {
      p_subject: id,
      p_status: status,
      p_reason: reason,
    }),
  );
}
