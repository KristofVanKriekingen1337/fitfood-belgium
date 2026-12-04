import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Barcode, Plus, Star, Utensils } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Select, Spinner } from "@/shared/ui";
import {
  archiveFood,
  favorites,
  foodCategories,
  reportFood,
  searchFoods,
  setFavorite,
} from "./api";
import { FoodEditor } from "./food-editor";
import {
  asDecimal,
  foodMetrics,
  localizedFoodName,
  metricValue,
  nutrientKeys,
} from "./model";
import type { Food, FoodMetric } from "./model";

const Scanner = lazy(() =>
  import("./barcode-scanner").then(({ BarcodeScanner }) => ({
    default: BarcodeScanner,
  })),
);

export function FoodPage({ id, admin }: { id: string; admin: boolean }) {
  const { t, i18n } = useTranslation();
  const client = useQueryClient();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [metric, setMetric] = useState<FoodMetric>("name");
  const [descending, setDescending] = useState(false);
  const [min, setMin] = useState("");
  const [max, setMax] = useState("");
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState<Food[]>([]);
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [editor, setEditor] = useState<{ food?: Food; barcode?: string }>();
  const [scanning, setScanning] = useState(false);
  const [action, setAction] = useState<{
    food: Food;
    kind: "archive" | "report";
  }>();
  const [reason, setReason] = useState("");
  const number = new Intl.NumberFormat(i18n.language, {
    maximumFractionDigits: 2,
  });
  const minimum = metric === "name" ? null : asDecimal(min);
  const maximum = metric === "name" ? null : asDecimal(max);
  const validRange =
    !Number.isNaN(minimum) &&
    !Number.isNaN(maximum) &&
    (minimum === null || maximum === null || maximum >= minimum);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(text.trim());
      setOffset(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text]);

  const params = {
    p_search: search,
    p_category: category || null,
    p_metric: metric,
    p_descending: descending,
    p_min: minimum,
    p_max: maximum,
    p_favorites: favoriteOnly,
    p_offset: offset,
  };
  const categoryQuery = useQuery({
    queryKey: ["food-categories", id],
    queryFn: foodCategories,
  });
  const favoritesQuery = useQuery({
    queryKey: ["favorites", id],
    queryFn: favorites,
  });
  const foodQuery = useQuery({
    queryKey: ["foods", id, params],
    queryFn: () => searchFoods(params),
    enabled: validRange,
  });
  const favoriteMutation = useMutation({
    mutationFn: ({ foodId, next }: { foodId: string; next: boolean }) =>
      setFavorite(foodId, next),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["favorites", id] });
      if (favoriteOnly)
        await client.invalidateQueries({ queryKey: ["foods", id] });
    },
  });
  const change = useMutation({
    mutationFn: ({
      food,
      kind,
      message,
    }: {
      food: Food;
      kind: "archive" | "report";
      message: string;
    }) =>
      kind === "archive" ? archiveFood(food.id) : reportFood(food.id, message),
    onSuccess: async (_result, { food, kind }) => {
      setAction(undefined);
      setReason("");
      if (kind === "archive") {
        setSelected((previous) =>
          previous.filter((entry) => entry.id !== food.id),
        );
        await client.invalidateQueries({ queryKey: ["foods", id] });
      }
    },
  });

  const onScan = useCallback((barcode: string) => {
    setScanning(false);
    setText(barcode);
    setCategory("");
    setFavoriteOnly(false);
  }, []);

  function chooseAction(food: Food, kind: "archive" | "report") {
    change.reset();
    setReason("");
    setAction({ food, kind });
  }

  function format(value: number | null) {
    return value === null ? "—" : number.format(value);
  }

  return (
    <div className="page-stack">
      <header className="page-heading heading-actions">
        <div>
          <h1>{t("food.title")}</h1>
          <p>{t("food.subtitle")}</p>
        </div>
        <Button
          onClick={() =>
            setEditor({
              barcode: /^[0-9]{6,18}$/.test(search) ? search : undefined,
            })
          }
          disabled={!categoryQuery.data}
        >
          <Plus size={19} aria-hidden="true" />
          {t("food.add")}
        </Button>
      </header>
      {editor && categoryQuery.data && (
        <FoodEditor
          key={editor.food?.id ?? editor.barcode ?? "new"}
          {...editor}
          id={id}
          categories={categoryQuery.data}
          onClose={() => {
            setEditor(undefined);
            setSelected([]);
          }}
        />
      )}
      <div className="panel form-stack">
        <div className="search-bar">
          <Field
            label={t("food.search")}
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={100}
          />
          <Button
            variant="outline"
            aria-expanded={scanning}
            onClick={() => setScanning(!scanning)}
          >
            <Barcode size={19} aria-hidden="true" />
            {t("food.scan")}
          </Button>
          <Button
            variant="outline"
            aria-pressed={favoriteOnly}
            onClick={() => {
              setFavoriteOnly(!favoriteOnly);
              setOffset(0);
            }}
          >
            <Star size={17} aria-hidden="true" />
            {t("food.favorites")}
          </Button>
        </div>
        <details>
          <summary>{t("food.searchFilters")}</summary>
          <div className="filter-fields">
            <Select
              label={t("food.category")}
              value={category}
              onChange={(event) => {
                setCategory(event.target.value);
                setOffset(0);
              }}
            >
              <option value="">{t("food.allCategories")}</option>
              {categoryQuery.data?.map((entry) => (
                <option value={entry.id} key={entry.id}>
                  {i18n.language === "nl" ? entry.name_nl : entry.name_en}
                </option>
              ))}
            </Select>
            <Select
              label={t("food.sortBy")}
              value={metric}
              onChange={(event) => {
                setMetric(event.target.value as FoodMetric);
                setOffset(0);
              }}
            >
              {foodMetrics.map((key) => (
                <option value={key} key={key}>
                  {t("food." + key)}
                </option>
              ))}
            </Select>
            <Select
              label={t("food.direction")}
              value={descending ? "desc" : "asc"}
              onChange={(event) => {
                setDescending(event.target.value === "desc");
                setOffset(0);
              }}
            >
              <option value="asc">{t("food.ascending")}</option>
              <option value="desc">{t("food.descending")}</option>
            </Select>
            {metric !== "name" && (
              <div className="form-grid">
                <Field
                  label={t("food.minimum")}
                  inputMode="decimal"
                  value={min}
                  onChange={(event) => {
                    setOffset(0);
                    setMin(event.target.value);
                  }}
                />
                <Field
                  label={t("food.maximum")}
                  inputMode="decimal"
                  value={max}
                  onChange={(event) => {
                    setOffset(0);
                    setMax(event.target.value);
                  }}
                />
              </div>
            )}
          </div>
        </details>
        {!validRange && <Notice tone="error">{t("food.invalidRange")}</Notice>}
      </div>
      {scanning && (
        <Suspense fallback={<Spinner />}>
          <Scanner onScan={onScan} onClose={() => setScanning(false)} />
        </Suspense>
      )}
      {selected.length > 0 && (
        <section className="panel form-stack">
          <div className="heading-actions">
            <h2>{t("food.compare")}</h2>
            <Button variant="ghost" onClick={() => setSelected([])}>
              {t("food.clearCompare")}
            </Button>
          </div>
          <div className="comparison-grid">
            {selected.map((food) => (
              <table key={food.id}>
                <caption>
                  {localizedFoodName(food, i18n.language)}{" "}
                  <small>{t("food.per100", { unit: food.basis })}</small>
                </caption>
                <tbody>
                  {foodMetrics
                    .filter((key) => key !== "name")
                    .map((key) => (
                      <tr key={key}>
                        <th scope="row">{t("food." + key)}</th>
                        <td>{format(metricValue(food, key))}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            ))}
          </div>
        </section>
      )}
      {action && (
        <form
          className="panel form-stack form-panel"
          onSubmit={(event) => {
            event.preventDefault();
            change.mutate({ ...action, message: reason.trim() });
          }}
        >
          <h2>
            {t(action.kind === "archive" ? "food.archive" : "food.report")} ·{" "}
            {action.food.name}
          </h2>
          {action.kind === "archive" ? (
            <p>{t("food.confirmArchive")}</p>
          ) : (
            <Field
              label={t("food.reportReason")}
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={3}
              maxLength={500}
              required
            />
          )}
          {change.isError && <Notice tone="error">{t("common.error")}</Notice>}
          <div className="actions">
            <Button
              type="submit"
              disabled={
                change.isPending ||
                (action.kind === "report" && reason.trim().length < 3)
              }
            >
              {t(action.kind === "archive" ? "food.archive" : "food.report")}
            </Button>
            <Button
              variant="ghost"
              onClick={() => setAction(undefined)}
              disabled={change.isPending}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      )}
      {!action && change.isSuccess && change.variables.kind === "report" && (
        <Notice>{t("food.reportSent")}</Notice>
      )}
      {favoriteMutation.isError && (
        <Notice tone="error">{t("common.error")}</Notice>
      )}
      {(categoryQuery.isError ||
        foodQuery.isError ||
        favoritesQuery.isError) && (
        <div className="form-stack">
          <Notice tone="error">{t("common.error")}</Notice>
          <div>
            <Button
              variant="outline"
              onClick={() =>
                void Promise.all([
                  categoryQuery.refetch(),
                  favoritesQuery.refetch(),
                  validRange && foodQuery.refetch(),
                ])
              }
            >
              {t("common.retry")}
            </Button>
          </div>
        </div>
      )}
      {validRange && foodQuery.isPending && <Spinner />}
      {validRange && foodQuery.data?.length === 0 && (
        <section className="panel panel-empty">
          <Utensils size={21} aria-hidden="true" />
          <h2>{t("food.noFoods")}</h2>
          <p>{t(search ? "food.anotherSearch" : "food.emptyCatalog")}</p>
        </section>
      )}
      {validRange &&
        foodQuery.data?.map((food) => {
          const name = localizedFoodName(food, i18n.language);
          const favorite = favoritesQuery.data?.has(food.id) ?? false;
          const comparing = selected.some((entry) => entry.id === food.id);
          return (
            <article className="panel food-record" key={food.id}>
              <header>
                <h2>{name}</h2>
                <p className="muted">
                  {[food.brand, t("food.per100", { unit: food.basis })]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </header>
              <div className="food-nutrient-line">
                {nutrientKeys.slice(0, 4).map((key) => (
                  <div key={key}>
                    <small>{t("food." + key)}</small>
                    <strong>{format(food[key])}</strong>
                  </div>
                ))}
              </div>
              <div className="actions">
                <Button
                  variant="ghost"
                  className="icon-button"
                  aria-label={t(
                    favorite ? "food.unfavorite" : "food.favorite",
                    { name },
                  )}
                  aria-pressed={favorite}
                  disabled={
                    favoritesQuery.isPending || favoriteMutation.isPending
                  }
                  onClick={() =>
                    favoriteMutation.mutate({
                      foodId: food.id,
                      next: !favorite,
                    })
                  }
                >
                  <Star size={19} fill={favorite ? "currentColor" : "none"} />
                </Button>
                <label className="check-label">
                  <input
                    type="checkbox"
                    checked={comparing}
                    disabled={!comparing && selected.length >= 4}
                    onChange={(event) =>
                      setSelected(
                        event.target.checked
                          ? [...selected, food]
                          : selected.filter((entry) => entry.id !== food.id),
                      )
                    }
                    aria-label={t("food.selectCompare", { name })}
                  />
                  {t("food.compare")}
                </label>
              </div>
              <details className="food-details">
                <summary>{t("food.description")}</summary>
                <div className="form-stack">
                  {food.description && <p>{food.description}</p>}
                  <p>
                    {t("food.saturated")} {format(food.saturated)} g ·{" "}
                    {t("food.unsaturated")} {format(food.unsaturated)} g
                  </p>
                  {food.servings.length > 0 && (
                    <ul>
                      {food.servings.map((item) => (
                        <li key={item.name}>
                          {item.name} · {format(item.quantity)} {food.basis}
                        </li>
                      ))}
                    </ul>
                  )}
                  {food.links.length > 0 && (
                    <ul>
                      {food.links.map((item, index) => (
                        <li key={index}>
                          <a
                            className="text-link"
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            {item.retailer}
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="actions">
                    {(admin || food.creator_id === id) && (
                      <>
                        <Button
                          variant="outline"
                          onClick={() => setEditor({ food })}
                        >
                          {t("food.edit")}
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={() => chooseAction(food, "archive")}
                        >
                          {t("food.archive")}
                        </Button>
                      </>
                    )}
                    <Button
                      variant="ghost"
                      onClick={() => chooseAction(food, "report")}
                    >
                      {t("food.report")}
                    </Button>
                  </div>
                </div>
              </details>
            </article>
          );
        })}
      {validRange &&
        foodQuery.isSuccess &&
        (offset > 0 || foodQuery.data.length === 24) && (
          <div className="actions">
            <Button
              variant="outline"
              disabled={!offset}
              onClick={() => setOffset(Math.max(offset - 24, 0))}
            >
              {t("common.previous")}
            </Button>
            <Button
              variant="outline"
              disabled={foodQuery.data.length !== 24 || offset >= 10000}
              onClick={() => setOffset(offset + 24)}
            >
              {t("common.next")}
            </Button>
          </div>
        )}
    </div>
  );
}
