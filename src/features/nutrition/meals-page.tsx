import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  asDecimal,
  localizedFoodName,
  nutrientKeys,
} from "@/features/food/model";
import { backend, result } from "@/shared/backend";
import { Button, Field, Notice, Spinner } from "@/shared/ui";
import { fetchMeals, removeMeal, saveMeal } from "./api";
import { FoodPicker } from "./food-picker";
import type { Meal, MealIngredient } from "./model";

type MealDraft = Pick<
  Meal,
  "name" | "description" | "portions" | "shared" | "ingredients"
>;

function useIngredients(id: string, ingredients: MealIngredient[]) {
  const keys = [...new Set(ingredients.map(({ food_id }) => food_id))].sort();
  return useQuery({
    queryKey: ["foods", id, "ingredients", keys],
    queryFn: async () =>
      (await result(backend().from("foods").select("*").in("id", keys))) ?? [],
    enabled: keys.length > 0,
  });
}

function MealForm({
  id,
  meal,
  onSaved,
  onClose,
}: {
  id: string;
  meal?: Meal;
  onSaved: () => Promise<void>;
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation();
  const [lines, setLines] = useState(
    meal?.ingredients.map((item) => ({
      ...item,
      amount: String(item.quantity),
      key: crypto.randomUUID(),
    })) ?? [],
  );
  const [picking, setPicking] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const ingredients = useIngredients(id, lines);
  const mutation = useMutation({
    mutationFn: (draft: MealDraft) => saveMeal(draft, meal?.id ?? null),
    onSuccess: async () => {
      await onSaved();
      onClose();
    },
  });
  return (
    <form
      className="panel form-panel form-stack"
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const name = String(form.get("name") ?? "").trim();
        const portions = asDecimal(String(form.get("portions") ?? ""));
        const normalized = lines.map((item) => ({
          food_id: item.food_id,
          quantity: asDecimal(item.amount) ?? Number.NaN,
        }));
        if (
          name.length < 2 ||
          !portions ||
          portions > 10000 ||
          !normalized.length ||
          normalized.some(
            (item) =>
              !Number.isFinite(item.quantity) ||
              item.quantity <= 0 ||
              item.quantity > 100000,
          )
        ) {
          setInvalid(true);
          return;
        }
        setInvalid(false);
        mutation.mutate({
          name,
          portions,
          ingredients: normalized,
          description: String(form.get("description") ?? ""),
          shared: form.has("shared"),
        });
      }}
    >
      <h2>{t(meal ? "nutrition.editMeal" : "nutrition.createMeal")}</h2>
      <Field
        label={t("nutrition.mealName")}
        name="name"
        defaultValue={meal?.name}
        maxLength={120}
        required
      />
      <Field
        label={t("food.description")}
        name="description"
        defaultValue={meal?.description ?? ""}
        maxLength={1000}
      />
      <Field
        label={t("nutrition.portions")}
        name="portions"
        inputMode="decimal"
        defaultValue={meal?.portions ?? 1}
        required
      />
      <label className="check-label">
        <input type="checkbox" name="shared" defaultChecked={meal?.shared} />
        {t("nutrition.shareMeal")}
      </label>
      <h3>{t("nutrition.ingredients")}</h3>
      {lines.map((item) => {
        const food = ingredients.data?.find(
          (entry) => entry.id === item.food_id,
        );
        const name = food
          ? localizedFoodName(food, i18n.language)
          : t("food.unknown");
        return (
          <div key={item.key} className="small-record heading-actions">
            <strong>{name}</strong>
            <div className="actions">
              <Field
                label={
                  t("nutrition.amount") + (food ? " (" + food.basis + ")" : "")
                }
                inputMode="decimal"
                value={item.amount}
                onChange={(event) =>
                  setLines(
                    lines.map((line) =>
                      line.key === item.key
                        ? { ...line, amount: event.target.value }
                        : line,
                    ),
                  )
                }
                required
              />
              <Button
                variant="ghost"
                aria-label={t("nutrition.removeIngredient", { name })}
                onClick={() =>
                  setLines(lines.filter((line) => line.key !== item.key))
                }
              >
                {t("common.delete")}
              </Button>
            </div>
          </div>
        );
      })}
      {ingredients.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {picking && (
        <FoodPicker
          id={id}
          onPick={(food) => {
            setLines([
              ...lines,
              {
                food_id: food.id,
                amount: "100",
                quantity: 100,
                key: crypto.randomUUID(),
              },
            ]);
            setPicking(false);
          }}
        />
      )}
      {!picking && (
        <div>
          <Button
            variant="outline"
            disabled={lines.length >= 50}
            onClick={() => setPicking(true)}
          >
            {t("nutrition.addIngredient")}
          </Button>
        </div>
      )}
      {(mutation.isError || invalid) && (
        <Notice tone="error">
          {t(invalid ? "nutrition.invalid" : "common.error")}
        </Notice>
      )}
      <div className="actions">
        <Button type="submit" disabled={mutation.isPending}>
          {t("common.save")}
        </Button>
        <Button variant="ghost" disabled={mutation.isPending} onClick={onClose}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}

function MealSummary({ id, meal }: { id: string; meal: Meal }) {
  const { t, i18n } = useTranslation();
  const query = useIngredients(id, meal.ingredients);
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  }).format;
  return (
    <div className="form-stack">
      {query.isPending && <Spinner />}
      {query.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {query.isSuccess && (
        <>
          <ul className="detail-list">
            {meal.ingredients.map((item, index) => {
              const food = query.data.find(
                (entry) => entry.id === item.food_id,
              );
              return (
                <li key={index}>
                  {food
                    ? localizedFoodName(food, i18n.language)
                    : t("food.unknown")}{" "}
                  · {number(item.quantity)} {food?.basis}
                </li>
              );
            })}
          </ul>
          <dl className="detail-list">
            {nutrientKeys.map((key) => {
              const values = meal.ingredients.map((item) => {
                const value = query.data.find(
                  (food) => food.id === item.food_id,
                )?.[key];
                return value == null ? null : (value * item.quantity) / 100;
              });
              const sum = values.some((value) => value === null)
                ? null
                : values.reduce<number>(
                    (total, value) => total + (value ?? 0),
                    0,
                  );
              return (
                <div key={key}>
                  <dt>{t("food." + key)}</dt>
                  <dd>
                    {sum === null ? "—" : number(sum / meal.portions)}{" "}
                    {key === "kcal" ? "kcal" : "g"} /{" "}
                    {t("nutrition.portion").toLowerCase()}
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </div>
  );
}

export function MealsPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const [shared, setShared] = useState(false);
  const [offset, setOffset] = useState(0);
  const [editor, setEditor] = useState<Meal | "new">();
  const [detail, setDetail] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const client = useQueryClient();
  const key = ["meals", id];
  const meals = useQuery({
    queryKey: [...key, shared, offset],
    queryFn: () => fetchMeals(id, shared, offset),
  });
  const refresh = () => client.invalidateQueries({ queryKey: key });
  const mutation = useMutation({
    mutationFn: (change: { copy: Meal } | { remove: string }) =>
      "remove" in change
        ? removeMeal(change.remove)
        : saveMeal({ ...change.copy, shared: false }, null),
    onSuccess: async () => {
      setConfirmation("");
      await refresh();
    },
  });
  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("nutrition.meals")}</h1>
          <p>{t("nutrition.mealsText")}</p>
        </div>
        <Button onClick={() => setEditor("new")}>
          <Plus size={19} aria-hidden="true" />
          {t("nutrition.createMeal")}
        </Button>
      </header>
      <div className="actions">
        <Button
          variant="outline"
          aria-pressed={!shared}
          onClick={() => {
            setOffset(0);
            setShared(false);
          }}
        >
          {t("nutrition.ownMeals")}
        </Button>
        <Button
          variant="outline"
          aria-pressed={shared}
          onClick={() => {
            setOffset(0);
            setShared(true);
          }}
        >
          {t("nutrition.sharedMeals")}
        </Button>
      </div>
      {editor && (
        <MealForm
          key={editor === "new" ? "new" : editor.id}
          id={id}
          meal={editor === "new" ? undefined : editor}
          onSaved={refresh}
          onClose={() => setEditor(undefined)}
        />
      )}
      {meals.isPending && <Spinner />}
      {meals.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void meals.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {mutation.isError && <Notice tone="error">{t("common.error")}</Notice>}
      {mutation.isSuccess && "copy" in mutation.variables && (
        <Notice>{t("common.saved")}</Notice>
      )}
      {meals.isSuccess && meals.data.length === 0 && (
        <p className="muted">{t("nutrition.noMeals")}</p>
      )}
      {meals.data?.map((row) => (
        <article className="panel form-stack" key={row.id}>
          <div className="heading-actions">
            <div>
              <h2>{row.name}</h2>
              {row.description && <p className="muted">{row.description}</p>}
            </div>
            <Button
              variant="ghost"
              aria-expanded={detail === row.id}
              onClick={() => setDetail(detail === row.id ? "" : row.id)}
            >
              {t("nutrition.ingredients")}
            </Button>
          </div>
          {detail === row.id && <MealSummary id={id} meal={row} />}
          <div className="actions">
            {shared ? (
              <Button
                variant="outline"
                onClick={() => mutation.mutate({ copy: row })}
                disabled={mutation.isPending}
              >
                {t("nutrition.copyMeal")}
              </Button>
            ) : (
              <>
                <Button variant="outline" onClick={() => setEditor(row)}>
                  {t("common.edit")}
                </Button>
                {confirmation === row.id ? (
                  <>
                    <span>{t("nutrition.deleteMeal")}</span>
                    <Button
                      variant="outline"
                      onClick={() => mutation.mutate({ remove: row.id })}
                      disabled={mutation.isPending}
                    >
                      {t("common.delete")}
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirmation("")}>
                      {t("common.cancel")}
                    </Button>
                  </>
                ) : (
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmation(row.id)}
                  >
                    {t("common.delete")}
                  </Button>
                )}
              </>
            )}
          </div>
        </article>
      ))}
      {meals.isSuccess && (offset > 0 || meals.data.length === 25) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={!offset}
            onClick={() => setOffset(offset - 25)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={meals.data.length !== 25 || offset >= 10000}
            onClick={() => setOffset(offset + 25)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </div>
  );
}
