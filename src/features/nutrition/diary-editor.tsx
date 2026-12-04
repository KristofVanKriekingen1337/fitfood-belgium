import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import type { Food } from "@/features/food/model";
import {
  asDecimal,
  balancedFats,
  localizedFoodName,
  nutrientKeys,
  nutritionInput,
} from "@/features/food/model";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import { fetchMeals, saveEntry } from "./api";
import { FoodPicker } from "./food-picker";
import type { DiaryDraft, DiaryEntry } from "./model";
import { localClock } from "./model";

export function DiaryEditor({
  existing,
  id,
  today,
  day,
  zone,
  onClose,
  onSaved,
  subject,
}: {
  existing?: DiaryEntry;
  id: string;
  subject?: string;
  today: string;
  day: string;
  zone: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { i18n, t } = useTranslation();
  const [origin, setOrigin] = useState<DiaryDraft["origin"]>(
    existing?.origin ?? "food",
  );
  const [food, setFood] = useState<Food>();
  const [shared, setShared] = useState(false);
  const [mealOffset, setMealOffset] = useState(0);
  const [selectedMeal, setSelectedMeal] = useState("");
  const [problem, setProblem] = useState("");
  const meals = useQuery({
    queryKey: subject
      ? ["coaching-meals", id, subject, shared, mealOffset]
      : ["meals", id, shared, mealOffset],
    queryFn: () => fetchMeals(subject ?? id, shared, mealOffset),
    enabled: !existing && origin === "meal",
  });
  const mutation = useMutation({
    mutationFn: ({ entry, refresh }: { entry: DiaryDraft; refresh: boolean }) =>
      saveEntry(entry, existing?.id ?? null, refresh, subject),
    onSuccess: async () => {
      await onSaved();
      onClose();
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");
    const data = new FormData(event.currentTarget);
    const text = (field: string) => String(data.get(field) ?? "").trim();
    const quantity = asDecimal(text("quantity"));
    const measured = nutritionInput.safeParse(
      Object.fromEntries(
        nutrientKeys.map((key) => [key, asDecimal(text(key))]),
      ),
    );
    const date = text("day");
    const status = text("status") === "planned" ? "planned" : "consumed";
    if (
      !quantity ||
      quantity <= 0 ||
      quantity > 100000 ||
      !date ||
      (!existing &&
        ((origin === "food" && !food) ||
          (origin === "meal" && !selectedMeal) ||
          (origin === "custom" &&
            (!measured.success ||
              !balancedFats(measured.data) ||
              !text("title")))))
    ) {
      setProblem("nutrition.invalid");
      return;
    }
    if (date > today && status === "consumed") {
      setProblem("nutrition.futureEntry");
      return;
    }
    mutation.mutate({
      entry: {
        origin,
        logged_on: date,
        logged_time: text("time"),
        status,
        quantity,
        notes: text("notes"),
        category: text("category"),
        unit: text("unit"),
        food_id: food?.id,
        meal_id: selectedMeal || undefined,
        title: text("title"),
        values_per_unit: measured.success ? measured.data : undefined,
      },
      refresh: data.has("refresh"),
    });
  }

  return (
    <form className="panel form-panel form-stack" onSubmit={submit}>
      <h2>{existing ? existing.title : t("nutrition.add")}</h2>
      {!existing && (
        <Select
          label={t("nutrition.source")}
          value={origin}
          onChange={(event) =>
            setOrigin(event.target.value as DiaryDraft["origin"])
          }
        >
          {(["food", "meal", "custom"] as const).map((source) => (
            <option value={source} key={source}>
              {t("nutrition." + source)}
            </option>
          ))}
        </Select>
      )}
      {!existing &&
        origin === "food" &&
        (!food ? (
          <FoodPicker id={id} onPick={setFood} />
        ) : (
          <div className="actions">
            <strong>{localizedFoodName(food, i18n.language)}</strong>
            <Button variant="ghost" onClick={() => setFood(undefined)}>
              {t("nutrition.pickFood")}
            </Button>
          </div>
        ))}
      {!existing && origin === "meal" && (
        <div className="form-stack">
          <div className="actions">
            <Button
              variant="outline"
              aria-pressed={!shared}
              onClick={() => {
                setSelectedMeal("");
                setMealOffset(0);
                setShared(false);
              }}
            >
              {t("nutrition.ownMeals")}
            </Button>
            <Button
              variant="outline"
              aria-pressed={shared}
              onClick={() => {
                setSelectedMeal("");
                setMealOffset(0);
                setShared(true);
              }}
            >
              {t("nutrition.sharedMeals")}
            </Button>
          </div>
          {meals.isPending && <Spinner />}
          {meals.isError && <Notice tone="error">{t("common.error")}</Notice>}
          <Select
            label={t("nutrition.pickMeal")}
            value={selectedMeal}
            onChange={(event) => setSelectedMeal(event.target.value)}
          >
            <option value="">{t("common.none")}</option>
            {meals.data?.map((meal) => (
              <option value={meal.id} key={meal.id}>
                {meal.name}
              </option>
            ))}
          </Select>
          {meals.isSuccess && (mealOffset > 0 || meals.data.length === 25) && (
            <div className="actions">
              <Button
                variant="outline"
                disabled={!mealOffset}
                onClick={() => {
                  setSelectedMeal("");
                  setMealOffset(mealOffset - 25);
                }}
              >
                {t("common.previous")}
              </Button>
              <Button
                variant="outline"
                disabled={meals.data.length !== 25 || mealOffset >= 10000}
                onClick={() => {
                  setSelectedMeal("");
                  setMealOffset(mealOffset + 25);
                }}
              >
                {t("common.next")}
              </Button>
            </div>
          )}
        </div>
      )}
      {!existing && origin === "custom" && (
        <>
          <Field
            label={t("nutrition.label")}
            name="title"
            maxLength={120}
            required
          />
          <p className="muted">{t("food.blankNutrients")}</p>
          <div className="form-grid">
            {nutrientKeys.map((key) => (
              <Field
                key={key}
                name={key}
                label={t("food." + key)}
                inputMode="decimal"
              />
            ))}
          </div>
        </>
      )}
      <div className="form-grid">
        <Field
          label={t("nutrition.day")}
          name="day"
          type="date"
          defaultValue={existing?.logged_on ?? day}
          required
        />
        <Field
          label={t("nutrition.time")}
          name="time"
          type="time"
          defaultValue={existing?.logged_time.slice(0, 5) ?? localClock(zone)}
          required
        />
        <Field
          label={t("nutrition.amount")}
          name="quantity"
          inputMode="decimal"
          defaultValue={existing?.quantity ?? 1}
          required
        />
        <Select
          label={t("nutrition.status")}
          name="status"
          defaultValue={
            existing?.status ?? (day > today ? "planned" : "consumed")
          }
        >
          <option value="consumed">{t("nutrition.consumed")}</option>
          <option value="planned">{t("nutrition.planned")}</option>
        </Select>
      </div>
      {!existing && origin === "food" && food && (
        <Select label={t("nutrition.unit")} name="unit" key={food.id}>
          <option value={food.basis}>{food.basis}</option>
          {food.servings.map((item) => (
            <option value={item.name} key={item.name}>
              {item.name} · {item.quantity} {food.basis}
            </option>
          ))}
        </Select>
      )}
      <Field
        label={t("nutrition.category")}
        name="category"
        defaultValue={existing?.category ?? ""}
        maxLength={60}
      />
      <Field
        label={t("nutrition.notes")}
        name="notes"
        defaultValue={existing?.notes ?? ""}
        maxLength={500}
      />
      {existing && (existing.food_id || existing.meal_id) && (
        <label className="check-label">
          <input type="checkbox" name="refresh" />
          {t("nutrition.refresh")}
        </label>
      )}
      {(problem || mutation.isError) && (
        <Notice tone="error">{t(problem || "common.error")}</Notice>
      )}
      <div className="actions">
        <Button type="submit" disabled={mutation.isPending}>
          {t(mutation.isPending ? "common.saving" : "common.save")}
        </Button>
        <Button variant="ghost" onClick={onClose} disabled={mutation.isPending}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
