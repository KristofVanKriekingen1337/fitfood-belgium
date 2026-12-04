import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { searchFoods } from "@/features/food/api";
import { localizedFoodName } from "@/features/food/model";
import type { Food } from "@/features/food/model";
import { Button, Field, Notice, Spinner } from "@/shared/ui";

export function FoodPicker({
  id,
  onPick,
}: {
  id: string;
  onPick: (food: Food) => void;
}) {
  const { t, i18n } = useTranslation();
  const [text, setText] = useState("");
  const [search, setSearch] = useState("");
  const [favorites, setFavorites] = useState(false);
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(text.trim());
      setOffset(0);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [text]);
  const query = useQuery({
    queryKey: ["foods", id, "pick", search, favorites, offset],
    queryFn: () =>
      searchFoods({
        p_search: search,
        p_favorites: favorites,
        p_offset: offset,
      }),
  });
  return (
    <section className="form-stack">
      <div className="search-bar">
        <Field
          label={t("food.search")}
          type="search"
          value={text}
          onChange={(event) => setText(event.target.value)}
        />
        <Button
          variant="outline"
          aria-pressed={favorites}
          onClick={() => {
            setOffset(0);
            setFavorites(!favorites);
          }}
        >
          {t("food.favorites")}
        </Button>
      </div>
      {query.isPending && <Spinner />}
      {query.isError && (
        <div className="actions">
          <Notice tone="error">{t("common.error")}</Notice>
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common.retry")}
          </Button>
        </div>
      )}
      {query.isSuccess && query.data.length === 0 && (
        <p className="muted">{t("food.noFoods")}</p>
      )}
      {query.data?.length ? (
        <ul className="choice-list">
          {query.data.map((food) => (
            <li key={food.id}>
              <Button variant="outline" onClick={() => onPick(food)}>
                {localizedFoodName(food, i18n.language)}
                {food.brand && " · " + food.brand}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      {query.isSuccess && (offset > 0 || query.data.length === 24) && (
        <div className="actions">
          <Button
            variant="outline"
            disabled={!offset}
            onClick={() => setOffset(offset - 24)}
          >
            {t("common.previous")}
          </Button>
          <Button
            variant="outline"
            disabled={query.data.length !== 24 || offset >= 10000}
            onClick={() => setOffset(offset + 24)}
          >
            {t("common.next")}
          </Button>
        </div>
      )}
    </section>
  );
}
