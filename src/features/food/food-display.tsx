import { categoryName, useFoodFormat } from "./format";
import {
  Apple,
  Beef,
  Candy,
  Carrot,
  CookingPot,
  Croissant,
  CupSoda,
  Droplet,
  Egg,
  Fish,
  Flame,
  Leaf,
  Milk,
  Nut,
  Pill,
  Snowflake,
  Soup,
  Utensils,
  Wheat,
  BicepsFlexed,
  Bean,
  Sandwich,
  Cookie,
  Package,
  BottleWine,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useState } from "react";
import { Select } from "@/shared/ui";
import { asDecimal, catalogKeys, portionValue, safeUrl } from "./model";
import type { Food, FoodCategory, CatalogKey } from "./model";

const icons: Record<string, typeof Apple> = {
  fruit: Apple,
  vegetables: Carrot,
  meat: Beef,
  fish: Fish,
  dairy: Milk,
  "plant-based": Leaf,
  eggs: Egg,
  bread: Croissant,
  grains: Wheat,
  pasta: Soup,
  legumes: Bean,
  nuts: Nut,
  snacks: Cookie,
  sweets: Candy,
  "protein-bars": Package,
  "protein-powders": BicepsFlexed,
  supplements: Pill,
  drinks: CupSoda,
  oils: Droplet,
  sauces: BottleWine,
  spreads: Sandwich,
  prepared: CookingPot,
  frozen: Snowflake,
  other: Utensils,
};
export function CategoryIcon({ id, size = 20 }: { id: string; size?: number }) {
  const Icon = icons[id] ?? Utensils;
  return <Icon size={size} aria-hidden />;
}
const macros = [
  ["kcal", Flame],
  ["protein", BicepsFlexed],
  ["carbs", Wheat],
  ["fat", Droplet],
] as const;

export function Macros({
  values,
}: {
  values: Partial<Record<CatalogKey, number | null>>;
}) {
  const { t } = useTranslation();
  const format = useFoodFormat();
  return (
    <dl className="catalog-macros">
      {macros.map(([key, Icon]) => (
        <div key={key}>
          <dt>
            <Icon size={18} aria-hidden />
            {t(key === "carbs" ? "food.carbShort" : "food." + key)}
          </dt>
          <dd>{format(values[key], key === "kcal" ? "kcal" : "g")}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FoodPreview({
  data,
  categories,
}: {
  data: FormData;
  categories: FoodCategory[];
}) {
  const { t, i18n } = useTranslation();
  const format = useFoodFormat();
  const field = (key: string) => String(data.get(key) ?? "").trim();
  const values = Object.fromEntries(
    catalogKeys.map((key) => [key, asDecimal(field(key))]),
  );
  const category = categories.find((c) => c.id === field("category_id"));
  return (
    <section className="food-preview" aria-label={t("food.preview")}>
      <h3>{t("food.preview")}</h3>
      <div className="preview-card">
        <div className="food-identity">
          <span className="catalog-symbol">
            <CategoryIcon id={category?.id ?? ""} size={28} />
          </span>
          <div>
            <strong>
              {field(i18n.language === "nl" ? "name_nl" : "name_en") ||
                field("name") ||
                t("food.name")}
            </strong>
            {field("brand") && <p>{field("brand")}</p>}
            <small>
              {categoryName(category, i18n.language)} ·{" "}
              {t("food.per", {
                amount: format(asDecimal(field("reference_amount"))),
                unit: field("basis"),
              })}
            </small>
          </div>
        </div>
        <Macros values={values} />
        <dl className="preview-fats">
          {["saturated", "unsaturated"].map((key) => (
            <div key={key}>
              <dt>{t("food." + key)}</dt>
              <dd>{format(values[key], "g")}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}

export function FoodDetails({ food }: { food: Food }) {
  const { t } = useTranslation();
  const format = useFoodFormat();
  const [size, setSize] = useState("");
  const amount =
    food.servings.find((s) => s.name === size)?.quantity ??
    food.reference_amount ??
    100;
  return (
    <>
      {food.description && <p>{food.description}</p>}
      <strong>
        {t("food.per", { amount: format(amount), unit: food.basis })}
      </strong>
      {food.servings.length > 0 && (
        <Select
          label={t("food.portions")}
          value={size}
          onChange={(event) => setSize(event.target.value)}
        >
          <option value="">
            {format(food.reference_amount ?? 100, food.basis)}
          </option>
          {food.servings.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name} · {format(item.quantity, food.basis)}
            </option>
          ))}
        </Select>
      )}
      <dl className="catalog-all" aria-live="polite">
        {catalogKeys.map((key) => (
          <div key={key}>
            <dt>{t("food." + key)}</dt>
            <dd>
              {format(
                portionValue(food[key], amount),
                key === "kcal" ? "kcal" : "g",
              )}
            </dd>
          </div>
        ))}
      </dl>
      {food.barcodes.length > 0 && (
        <p>
          {t("food.barcodes")} · {food.barcodes.join(", ")}
        </p>
      )}
      {food.links
        .filter((link) => safeUrl(link.url))
        .map((item, i) => (
          <a
            key={i}
            href={item.url}
            className="text-link"
            target="_blank"
            rel="noopener noreferrer"
          >
            {item.retailer || new URL(item.url).hostname}
          </a>
        ))}
    </>
  );
}
