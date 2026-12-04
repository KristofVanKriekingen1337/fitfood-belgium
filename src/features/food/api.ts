import { backend, result } from "@/shared/backend";
import type { FoodInput, FoodMetric } from "./model";

export type FoodSearch = {
  p_search?: string;
  p_category?: string | null;
  p_metric?: FoodMetric;
  p_descending?: boolean;
  p_min?: number | null;
  p_max?: number | null;
  p_favorites?: boolean;
  p_offset?: number;
};
export type FoodReport = {
  id: string;
  food_id: string;
  reporter_id: string | null;
  reason: string;
  created_at: string;
  resolved_at: string | null;
};

export async function searchFoods(search: FoodSearch) {
  return (await result(backend().rpc("search_foods", search))) ?? [];
}

export async function foodCategories() {
  return (
    (await result(
      backend().from("food_categories").select("*").order("name_en"),
    )) ?? []
  );
}

export function saveFood(food: FoodInput, id: string | null) {
  return result(backend().rpc("save_food", { p_id: id, p_food: food }));
}

export function archiveFood(id: string) {
  return result(backend().rpc("archive_food", { p_id: id }));
}

export async function favorites() {
  const rows = await result(
    backend().from("food_favorites").select("food_id").range(0, 999),
  );
  return new Set(rows?.map(({ food_id }) => food_id));
}

export function setFavorite(id: string, favorite: boolean) {
  const table = backend().from("food_favorites");
  return result(
    favorite
      ? table.upsert({ food_id: id }, { ignoreDuplicates: true })
      : table.delete().eq("food_id", id),
  );
}

export function reportFood(id: string, reason: string) {
  return result(backend().from("food_reports").insert({ food_id: id, reason }));
}
