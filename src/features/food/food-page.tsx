import { categoryName, useFoodFormat } from "./format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Barcode,
  Plus,
  Star,
  Utensils,
  Search,
  Pencil,
  Archive,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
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
import { CategoryIcon, FoodDetails, Macros } from "./food-display";
import "./catalog.css";
import { FoodEditor } from "./food-editor";
import {
  asDecimal,
  foodMetrics,
  localizedFoodName,
  metricValue,
  categoryFor,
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
  const format = useFoodFormat();
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!saved) return;
    const timeout = window.setTimeout(() => setSaved(false), 4000);
    return () => window.clearTimeout(timeout);
  }, [saved]);
  const [expanded, setExpanded] = useState("");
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
    setMetric("name");
    setOffset(0);
    setMin("");
    setMax("");
    setFavoriteOnly(false);
  }, []);

  function chooseAction(food: Food, kind: "archive" | "report") {
    change.reset();
    setReason("");
    setAction({ food, kind });
  }

  const categories = categoryQuery.data?.filter((c) => !c.mapped_to) ?? [];
  const shortcuts = [
    "snacks",
    "fruit",
    "vegetables",
    "grains",
    "meat",
    "dairy",
  ];
  const visible = shortcuts
    .map((id) => categories.find((c) => c.id === id))
    .filter((c) => c !== undefined);
  function filterCategory(value: string) {
    setCategory(value);
    setOffset(0);
  }
  const foods = validRange ? foodQuery.data : undefined;
  const page = Math.floor(offset / 24) + 1;

  return (
    <div className="page-stack fancy-workspace food-catalog">
      <header className="heading-actions catalog-title">
        <div className="fancy-title">
          <Utensils size={46} aria-hidden />
          <div>
            <h1>{t("food.title")}</h1>
            <p>{t("food.subtitle")}</p>
          </div>
        </div>
        <Button
          onClick={() => {
            setSaved(false);
            setEditor({
              barcode: /^[0-9]{6,18}$/.test(search) ? search : undefined,
            });
          }}
          disabled={!categories.length}
        >
          <Plus size={19} aria-hidden="true" />
          {t("food.add")}
        </Button>
      </header>
      {saved && !editor && <Notice>{t("food.saved")}</Notice>}
      {editor && categoryQuery.data && (
        <FoodEditor
          key={editor.food?.id ?? editor.barcode ?? "new"}
          {...editor}
          id={id}
          categories={categories}
          onClose={(success) => {
            setEditor(undefined);
            if (success) {
              setSaved(true);
              setSelected([]);
            }
          }}
        />
      )}
      <div className="catalog-tools">
        <div className="search-bar">
          <div className="food-search">
            <Search size={22} aria-hidden />
            <Field
              placeholder={t("food.searchHint")}
              label={t("food.search")}
              type="search"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={100}
            />
          </div>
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
        <div
          className="actions catalog-categories"
          role="group"
          aria-label={t("food.category")}
        >
          <Button
            variant={category ? "outline" : "primary"}
            aria-pressed={!category}
            onClick={() => filterCategory("")}
          >
            <Utensils size={18} aria-hidden />
            {t("food.all")}
          </Button>
          {visible.map((c) => (
            <Button
              key={c.id}
              variant={category === c.id ? "primary" : "outline"}
              aria-pressed={category === c.id}
              onClick={() => filterCategory(c.id)}
            >
              <CategoryIcon id={c.id} />
              {categoryName(c, i18n.language)}
            </Button>
          ))}
          <Select
            label={t("food.category")}
            value={shortcuts.includes(category) ? "" : category}
            onChange={(e) => filterCategory(e.target.value)}
          >
            <option value="">{t("food.filters")}</option>
            {categories.map((entry) => (
              <option value={entry.id} key={entry.id}>
                {categoryName(entry, i18n.language)}
              </option>
            ))}
          </Select>
        </div>
        <div className="catalog-sort">
          <strong aria-live="polite">
            {foods?.length
              ? t("food.range", {
                  start: offset + 1,
                  end: offset + foods.length,
                })
              : null}
          </strong>
          <Select
            label={t("food.sortBy")}
            value={metric}
            onChange={(event) => {
              setMetric(event.target.value as FoodMetric);
              setMin("");
              setMax("");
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
          <p className="muted">{t("food.mixed")}</p>
          <div
            className="compare-scroll"
            tabIndex={0}
            role="region"
            aria-label={t("food.compare")}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">
                    {t("food.per100", { unit: selected[0]?.basis })}
                  </th>
                  {selected.map((food) => (
                    <th key={food.id} scope="col">
                      {localizedFoodName(food, i18n.language)}
                      <small>{food.brand}</small>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {foodMetrics
                  .filter((key) => key !== "name")
                  .map((key) => (
                    <tr key={key}>
                      <th scope="row">{t("food." + key)}</th>
                      {selected.map((food) => (
                        <td key={food.id}>
                          {format(
                            metricValue(food, key),
                            key === "fat_ratio"
                              ? ""
                              : key === "kcal"
                                ? "kcal"
                                : "g",
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
            </table>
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
      {!!foods?.length && (
        <div className="catalog-results">
          <div className="catalog-head" aria-hidden>
            <span>{t("food.food")}</span>
            <span>{t("food.category")}</span>
            <span>{t("food.basis")}</span>
          </div>
          {foods.map((food) => {
            const name = localizedFoodName(food, i18n.language);
            const favorite = favoritesQuery.data?.has(food.id) ?? false;
            const comparing = selected.some((entry) => entry.id === food.id);
            const group = categoryFor(
              categoryQuery.data ?? [],
              food.category_id,
            );
            const open = expanded === food.id;
            const canEdit = admin || food.creator_id === id;
            return (
              <article className="catalog-row" key={food.id}>
                <h2>
                  <button
                    className="food-identity"
                    aria-expanded={open}
                    onClick={() => setExpanded(open ? "" : food.id)}
                  >
                    <span className="catalog-symbol">
                      <CategoryIcon id={group?.id ?? ""} size={26} />
                    </span>
                    <span>
                      {name}
                      <small>
                        {[food.brand, t("food.per100", { unit: food.basis })]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                    </span>
                  </button>
                </h2>
                <span className="food-tag" data-group={group?.id}>
                  <CategoryIcon id={group?.id ?? ""} size={17} />
                  {categoryName(group, i18n.language)}
                </span>
                <Macros values={food} />
                <div className="actions catalog-row-actions">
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
                      disabled={
                        !comparing &&
                        (selected.length >= 4 ||
                          (selected.length > 0 &&
                            selected[0]?.basis !== food.basis))
                      }
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? [...selected, food]
                            : selected.filter((entry) => entry.id !== food.id),
                        )
                      }
                      aria-label={t("food.selectCompare", { name })}
                    />
                    {t("food.compareShort")}
                  </label>

                  {canEdit && (
                    <>
                      <Button
                        variant="outline"
                        aria-label={t("food.edit") + " · " + name}
                        onClick={() => {
                          setSaved(false);
                          setEditor({
                            food: {
                              ...food,
                              category_id: group?.id ?? food.category_id,
                            },
                          });
                        }}
                      >
                        <Pencil size={17} aria-hidden />
                      </Button>
                      <Button
                        variant="outline"
                        aria-label={t("food.archive") + " · " + name}
                        onClick={() => chooseAction(food, "archive")}
                      >
                        <Archive size={17} aria-hidden />
                      </Button>
                    </>
                  )}
                </div>
                {open && (
                  <section className="form-stack food-details">
                    <h3>{t("food.details")}</h3>
                    <FoodDetails food={food} />
                    <div>
                      <Button
                        variant="outline"
                        onClick={() => chooseAction(food, "report")}
                      >
                        {t("food.report")}
                      </Button>
                    </div>
                  </section>
                )}
              </article>
            );
          })}
        </div>
      )}
      {foods && (offset > 0 || foods.length === 24) && (
        <div className="actions catalog-pages">
          <Button
            variant="outline"
            disabled={!offset}
            aria-label={t("common.previous")}
            onClick={() => setOffset(offset - 24)}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <strong aria-current="page">{page}</strong>
          <Button
            variant="outline"
            disabled={foods.length !== 24 || offset + 24 > 10000}
            aria-label={t("common.next")}
            onClick={() => setOffset(offset + 24)}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
