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
import { foodMeasurement, localClock } from "./model";

export function DiaryEditor({
  existing,
  initialOrigin = "food",
  headingRef,
  id,
  today,
  day,
  zone,
  onClose,
  onSaved,
}: {
  existing?: DiaryEntry;
  initialOrigin?: DiaryDraft["origin"];
  headingRef?: (heading: HTMLHeadingElement | null) => void;
  id: string;
  today: string;
  day: string;
  zone: string;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const { i18n, t } = useTranslation();
  const [origin, setOrigin] = useState<DiaryDraft["origin"]>(
    existing?.origin ?? initialOrigin,
  );
  const [food, setFood] = useState<Food>();
  const [sizeName, setSizeName] = useState("");
  const historicalMeasurement = existing && foodMeasurement(existing);
  const basis = food?.basis ?? historicalMeasurement?.basis;
  const sizes = food?.servings.filter((item) => item.name !== food.basis) ?? [];
  const initialCount = historicalMeasurement
    ? (historicalMeasurement.count ?? 1)
    : (existing?.quantity ?? 1);
  const size = historicalMeasurement
    ? historicalMeasurement.amount / initialCount
    : sizes.find((item) => item.name === sizeName)?.quantity;
  const [quantity, setQuantity] = useState(String(initialCount));
  const [amountOverride, setAmountOverride] = useState<string>();
  const [shared, setShared] = useState(false);
  const [mealOffset, setMealOffset] = useState(0);
  const [selectedMeal, setSelectedMeal] = useState("");
  const [problem, setProblem] = useState("");
  const meals = useQuery({
    queryKey: ["meals", id, shared, mealOffset],
    queryFn: () => fetchMeals(id, shared, mealOffset),
    enabled: !existing && origin === "meal",
  });
  const mutation = useMutation({
    mutationFn: ({ entry, refresh }: { entry: DiaryDraft; refresh: boolean }) =>
      saveEntry(entry, existing?.id ?? null, refresh),
    onSuccess: async () => {
      await onSaved();
      onClose();
    },
  });
  const measureLabel = t(
    basis === "ml" ? "nutrition.totalMilliliters" : "nutrition.totalGrams",
  );
  const count = asDecimal(quantity);
  const amountFormat = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 3,
    useGrouping: false,
  });
  const measurementChanged =
    !existing || count !== initialCount || amountOverride !== undefined;
  const suggestedTotal =
    size !== undefined && count !== null && Number.isFinite(count)
      ? amountFormat.format(count * size)
      : "";
  const total =
    amountOverride ??
    (historicalMeasurement && !measurementChanged
      ? new Intl.NumberFormat(i18n.language, {
          maximumFractionDigits: 6,
          useGrouping: false,
        }).format(historicalMeasurement.amount)
      : suggestedTotal);

  function chooseFood(next?: Food) {
    setFood(next);
    setSizeName("");
    setQuantity("1");
    setAmountOverride(undefined);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");
    const data = new FormData(event.currentTarget);
    const text = (field: string) => String(data.get(field) ?? "").trim();
    const saveMeasurement = Boolean(basis && measurementChanged);
    const entryQuantity = saveMeasurement
      ? asDecimal(total)
      : historicalMeasurement
        ? existing?.quantity
        : count;
    const measured = nutritionInput.safeParse(
      Object.fromEntries(
        nutrientKeys.map((key) => [key, asDecimal(text(key))]),
      ),
    );
    const date = text("day");
    const status = text("status") === "planned" ? "planned" : "consumed";
    if (
      !count ||
      count <= 0 ||
      count > 100000 ||
      !entryQuantity ||
      entryQuantity <= 0 ||
      entryQuantity > 100000 ||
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
        quantity: entryQuantity,
        notes: text("notes"),
        unit: basis ?? existing?.unit,
        ...(saveMeasurement
          ? { portion_count: count, portion_size: sizeName || undefined }
          : {}),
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
      <h2 ref={headingRef} tabIndex={headingRef ? -1 : undefined}>
        {existing ? existing.title : t("nutrition.add")}
      </h2>
      {!existing && (
        <Select
          label={t("nutrition.source")}
          value={origin}
          onChange={(event) => {
            setOrigin(event.target.value as DiaryDraft["origin"]);
            chooseFood();
          }}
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
          <FoodPicker id={id} onPick={chooseFood} />
        ) : (
          <div className="actions">
            <strong>{localizedFoodName(food, i18n.language)}</strong>
            <Button variant="ghost" onClick={() => chooseFood()}>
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
      {food && sizes.length > 0 && (
        <Select
          label={t("nutrition.unit")}
          value={sizeName}
          onChange={(event) => {
            setSizeName(event.target.value);
            setAmountOverride(undefined);
          }}
        >
          <option value="">
            {t("nutrition.measureDirectly", { unit: food.basis })}
          </option>
          {sizes.map((item) => (
            <option value={item.name} key={item.name}>
              {item.name} · {amountFormat.format(item.quantity)} {food.basis}
            </option>
          ))}
        </Select>
      )}
      {historicalMeasurement?.sizeName && (
        <Field
          label={t("nutrition.unit")}
          value={historicalMeasurement.sizeName}
          readOnly
        />
      )}
      {(origin !== "food" || food || existing) && (
        <div className="form-grid">
          <Field
            label={t(basis ? "nutrition.loggedPortions" : "nutrition.amount")}
            inputMode="decimal"
            value={quantity}
            onChange={(event) => setQuantity(event.target.value)}
            required
          />
          {basis && (
            <Field
              label={measureLabel}
              inputMode="decimal"
              value={total}
              onChange={(event) => setAmountOverride(event.target.value)}
              hint={t("nutrition.amountUsedForNutrition")}
              required
            />
          )}
        </div>
      )}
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
