import type {
  Config,
  Settings,
  Snapshot,
  Item,
} from "@/features/coaching/dashboard-model";
import type {
  Account,
  AdminMember,
  AdminTrainerApplication,
  OwnProfile,
  TrainerApplication,
} from "@/features/account/api";
import type {
  CoachingMember,
  Notification,
  PrivateNote,
  Relationship,
  RosterTrainee,
  TrainerListing,
} from "@/features/coaching/api";
import type {
  CoachingInfo,
  CoachingVideo,
  VideoReply,
} from "@/features/coaching/feedback-api";
import type { Achievement, Goal } from "@/features/engagement/api";
import type { FoodReport, FoodSearch } from "@/features/food/api";
import type {
  Habit,
  HabitCompletion,
  HabitStreak,
  HabitTemplate,
} from "@/features/habits/api";
import type { Food, FoodCategory, FoodInput } from "@/features/food/model";
import type {
  DiaryDayTag,
  DiaryDraft,
  DiaryEntry,
  Meal,
  MealIngredient,
  TargetRevision,
  Targets,
  WaterEntry,
} from "@/features/nutrition/model";
import type {
  BodyMeasurement,
  NutritionDay,
  RecordPoint,
  TrainingDay,
} from "@/features/reporting/api";
import type {
  Actual,
  Exercise,
  ExerciseInput,
  Program,
  Template,
  Workout,
} from "@/features/training/model";

type Table<Row> = {
  Row: Row;
  Insert: Partial<Row>;
  Update: Partial<Row>;
  Relationships: [];
};
type Rpc<Args, Returns = undefined> = { Args: Args; Returns: Returns };

type ProfileParameters = {
  p_username: string;
  p_display_name: string;
  p_avatar: string;
  p_language: string;
  p_timezone: string;
  p_units: string;
};

export type Database = {
  public: {
    Tables: {
      profiles: Table<OwnProfile & { created_at: string }>;
      trainer_applications: Table<
        TrainerApplication & {
          decided_by: string | null;
          decided_at: string | null;
        }
      >;
      food_categories: Table<FoodCategory>;
      foods: Table<Food & { search_terms: unknown }>;
      food_favorites: Table<{ user_id: string; food_id: string }>;
      food_reports: Table<FoodReport>;
      diary_entries: Table<DiaryEntry>;
      diary_day_tags: {
        Row: { owner_id: string; logged_on: string; tag: DiaryDayTag };
        Insert: { logged_on: string; tag: DiaryDayTag };
        Update: never;
        Relationships: [];
      };
      meals: Table<Meal>;
      water_entries: Table<WaterEntry>;
      nutrition_targets: Table<TargetRevision>;
      habits: Table<Habit>;
      habit_templates: Table<HabitTemplate>;
      habit_completions: Table<HabitCompletion>;
      exercises: Table<
        Exercise & {
          search_words: string;
          source: string;
          source_commit: string | null;
          source_repository: string | null;
          imported_at: string | null;
          updated_at: string;
          image_manifest: unknown;
          customized: boolean;
          reviewed_at: string | null;
          reviewed_by: string | null;
        }
      >;
      exercise_favorites: Table<{ user_id: string; exercise_id: string }>;
      training_programs: Table<Program>;
      workouts: Table<Workout>;
      private_coaching_notes: Table<PrivateNote>;
      trainer_relationships: Table<
        Pick<
          Relationship,
          "id" | "trainee_id" | "trainer_id" | "status" | "updated_at"
        > & { created_at: string }
      >;
      trainee_coaching_info: Table<CoachingInfo>;
      trainee_coaching_info_shares: Table<{ relationship_id: string }>;
      coaching_messages: {
        Row: {
          id: number;
          relationship_id: string;
          author_id: string;
          client_id: string;
          attachment_digest: string;
          body: string;
          created_at: string;
          read_at: string | null;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
      coaching_videos: {
        Row: CoachingVideo;
        Insert: Pick<
          CoachingVideo,
          "relationship_id" | "youtube_id" | "recorded_on"
        > & { caption?: string };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "coaching_videos_relationship_id_fkey";
            columns: ["relationship_id"];
            isOneToOne: false;
            referencedRelation: "trainer_relationships";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "coaching_videos_message_id_fkey";
            columns: ["message_id"];
            isOneToOne: false;
            referencedRelation: "coaching_messages";
            referencedColumns: ["id"];
          },
        ];
      };
      coaching_video_comments: {
        Row: VideoReply;
        Insert: Pick<VideoReply, "video_id" | "body">;
        Update: never;
        Relationships: [];
      };
      notifications: {
        Row: Notification;
        Insert: never;
        Update: Pick<Notification, "read_at">;
        Relationships: [
          {
            foreignKeyName: "notifications_coaching_video_id_fkey";
            columns: ["coaching_video_id"];
            isOneToOne: false;
            referencedRelation: "coaching_videos";
            referencedColumns: ["id"];
          },
        ];
      };
      body_measurements: Table<BodyMeasurement>;
      goals: Table<Goal>;
    };
    Views: Record<never, never>;
    Functions: {
      add_coaching_measurement: Rpc<
        {
          p_relation: string;
          p_measured_on: string;
          p_metric: string;
          p_quantity: number;
        },
        string
      >;
      admin_trainer_applications: Rpc<
        { p_offset?: number },
        AdminTrainerApplication[]
      >;
      get_account: Rpc<Record<never, never>, Account[]>;
      complete_onboarding: Rpc<ProfileParameters & { p_adult: boolean }>;
      update_profile: Rpc<ProfileParameters>;
      save_hidden_menu_items: Rpc<{ p_hidden: string[] }>;
      apply_as_trainer: Rpc<{
        p_biography: string;
        p_specialties: string;
        p_qualifications: string;
        p_experience: string;
        p_motivation: string;
        p_website_url: string;
      }>;
      review_trainer: Rpc<{
        p_application: string;
        p_decision: string;
        p_reason: string;
      }>;
      admin_members: Rpc<{ p_search: string; p_offset: number }, AdminMember[]>;
      moderate_account: Rpc<{
        p_subject: string;
        p_status: string;
        p_reason: string;
      }>;
      search_foods: Rpc<FoodSearch, Food[]>;
      save_food: Rpc<{ p_id: string | null; p_food: FoodInput }, string>;
      archive_food: Rpc<{ p_id: string }>;
      save_diary_entry: Rpc<
        {
          p_id: string | null;
          p_entry: DiaryDraft;
          p_refresh: boolean;
          p_subject?: string;
        },
        string
      >;
      remove_diary_entry: Rpc<{ p_id: string; p_subject?: string }>;
      copy_diary: Rpc<
        { p_from: string; p_to: string; p_id: string | null },
        number
      >;
      save_meal: Rpc<
        {
          p_id: string | null;
          p_name: string;
          p_description: string;
          p_portions: number;
          p_shared: boolean;
          p_ingredients: MealIngredient[];
        },
        string
      >;
      remove_meal: Rpc<{ p_id: string }>;
      save_nutrition_targets: Rpc<{
        p_day: string;
        p_targets: Targets;
        p_reason: string;
        p_subject?: string;
      }>;
      save_habit: Rpc<
        { p_id: string | null; p_name: string; p_category: string },
        string
      >;
      move_habit: Rpc<{ p_id: string; p_forward: boolean }>;
      habit_streaks: Rpc<{ p_day: string }, HabitStreak[]>;
      review_exercise_import: Rpc<{ approval: string | null }, unknown>;
      save_exercise: Rpc<
        { p_id: string | null; p_data: ExerciseInput | { restore_text: true } },
        string
      >;
      save_program: Rpc<
        {
          p_id: string | null;
          p_name: string;
          p_description: string;
          p_templates: Template[];
          p_archive: boolean;
        },
        string
      >;
      start_workout: Rpc<
        {
          p_title: string;
          p_program: string | null;
          p_template: string | null;
          p_source: string | null;
        },
        string
      >;
      save_workout: Rpc<
        {
          p_id: string;
          p_revision: number;
          p_day: string;
          p_title: string;
          p_notes: string;
          p_actual: Actual[];
          p_finish: boolean;
          p_subject?: string;
        },
        number
      >;
      trainer_directory: Rpc<
        { p_search: string; p_offset: number },
        TrainerListing[]
      >;
      send_coaching_message: Rpc<
        {
          p_relation: string;
          p_client: string;
          p_body: string;
          p_videos: string[];
          p_title?: string;
          p_recorded?: string;
        },
        number
      >;
      read_coaching_messages: Rpc<{ p_relation: string; p_ids: number[] }>;
      unread_coaching_messages: Rpc<
        Record<never, never>,
        { relationship_id: string; unread: number }[]
      >;
      coach_cards: Rpc<
        { p_ids: string[] },
        { trainer_id: string; specialties: string }[]
      >;
      coaching_connections: Rpc<Record<never, never>, Relationship[]>;
      trainee_cards: Rpc<{ p_ids: string[]; p_preview?: Config }, Snapshot[]>;
      dashboard_items: Rpc<
        { p_relation: string },
        { goals: Item[]; habits: Item[] }
      >;
      dashboard_presets: Rpc<{ p_settings?: Settings }, Settings | null>;
      dashboard_preferences: Rpc<{ p_relation: string; p_config: Config }>;
      manage_assignment: Rpc<
        { p_relation: string; p_kind: string; p_data: object },
        string
      >;
      trainee_history: Rpc<
        { p_filter: string; p_search: string; p_offset: number },
        Pick<Relationship, "id" | "username" | "display_name" | "status">[]
      >;
      my_trainees: Rpc<{ p_search: string; p_offset: number }, RosterTrainee[]>;
      request_coaching: Rpc<{ p_trainer: string }, string>;
      change_coaching: Rpc<{ p_relation: string; p_status: string }>;
      coaching_profile: Rpc<{ p_relation: string }, CoachingMember[]>;
      nutrition_daily: Rpc<
        { p_subject: string; p_from: string; p_to: string; p_metric: string },
        NutritionDay[]
      >;
      training_daily: Rpc<
        {
          p_subject: string;
          p_from: string;
          p_to: string;
          p_exercise: string;
          p_metric: string;
        },
        TrainingDay[]
      >;
      personal_best: Rpc<
        { p_subject: string; p_exercise: string; p_metric: string },
        RecordPoint[]
      >;
      completed_workouts: Rpc<{ p_subject: string }, number>;
      gamification_enabled: Rpc<Record<never, never>, boolean>;
      my_achievements: Rpc<Record<never, never>, Achievement[]>;
      set_gamification: Rpc<{ p_enabled: boolean }>;
      export_my_data: Rpc<Record<never, never>, Record<string, unknown> | null>;
      my_account_activity: Rpc<
        Record<never, never>,
        { id: string; action: string; created_at: string }[]
      >;
      admin_statistics: Rpc<
        Record<never, never>,
        Record<
          | "users"
          | "active"
          | "trainers"
          | "relationships"
          | "foods"
          | "workouts",
          number
        > | null
      >;
      assign_program: Rpc<{ p_relation: string; p_program: string }, string>;
    };
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
