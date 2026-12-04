import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Select } from "@/shared/ui";
import { saveFood, searchFoods } from "./api";
import { asDecimal, foodInput, nutrientKeys } from "./model";
import type { Food, FoodCategory, FoodInput } from "./model";

type Props = {
  id: string;
  categories: FoodCategory[];
  food?: Food;
  barcode?: string;
  onClose: () => void;
};

function splitRows(value: string) {
  return value
    .split("\n")
    .map((row) => row.trim())
    .filter(Boolean);
}

function formValues(data: FormData) {
  const text = (name: string) => String(data.get(name) ?? "").trim();
  const nutrients = Object.fromEntries(
    nutrientKeys.map((key) => [key, asDecimal(text(key))]),
  );
  const servings = splitRows(text("servings")).map((row) => {
    const [name = "", quantity = ""] = row.split("|", 2);
    return { name: name.trim(), quantity: asDecimal(quantity) };
  });
  const links = splitRows(text("links")).map((row) => {
    const [retailer = "", url = ""] = row.split("|", 2);
    return { retailer: retailer.trim(), url: url.trim() };
  });
  return foodInput.safeParse({
    name: text("name"),
    name_en: text("name_en") || null,
    name_nl: text("name_nl") || null,
    brand: text("brand") || null,
    description: text("description") || null,
    category_id: text("category_id"),
    basis: text("basis"),
    barcodes: [...new Set(splitRows(text("barcodes")))],
    servings,
    links,
    ...nutrients,
  });
}

const words = ["name", "brand", "name_en", "name_nl"] as const;
const labels = {
  name: "food.name",
  brand: "food.brand",
  name_en: "food.nameEn",
  name_nl: "food.nameNl",
};

export function FoodEditor({ id, categories, food, barcode, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const [problem, setProblem] = useState("");
  const [checking, setChecking] = useState(false);
  const [duplicates, setDuplicates] = useState<{
    foods: Food[];
    values: FoodInput;
  }>();
  const client = useQueryClient();
  const commit = useMutation({
    mutationFn: (values: FoodInput) => saveFood(values, food?.id ?? null),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: ["foods", id] });
      onClose();
    },
  });
  const area = [
    {
      key: "servings",
      help: "food.servingHelp",
      value: food?.servings
        .map((item) => item.name + " | " + item.quantity)
        .join("\n"),
    },
    {
      key: "barcodes",
      help: "food.barcodeHelp",
      value: food?.barcodes.join("\n") ?? barcode,
    },
    {
      key: "links",
      help: "food.linkHelp",
      value: food?.links
        .map((item) => item.retailer + " | " + item.url)
        .join("\n"),
    },
  ] as const;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");
    const parsed = formValues(new FormData(event.currentTarget));
    if (!parsed.success) {
      setProblem(
        parsed.error.issues[0]?.message === "food.invalidFats"
          ? "food.invalidFats"
          : "food.invalidFood",
      );
      return;
    }
    if (food) {
      commit.mutate(parsed.data);
      return;
    }
    setChecking(true);
    try {
      const { name, barcodes } = parsed.data;
      const matches = await Promise.all(
        [name, ...barcodes].map((p_search) => searchFoods({ p_search })),
      );
      const unique = [
        ...new Map(matches.flat().map((entry) => [entry.id, entry])).values(),
      ];
      if (unique.length) {
        setDuplicates({ foods: unique.slice(0, 5), values: parsed.data });
      } else {
        commit.mutate(parsed.data);
      }
    } catch {
      setProblem("common.error");
    } finally {
      setChecking(false);
    }
  }

  const busy = checking || commit.isPending;
  return (
    <form
      className="panel form-stack form-panel"
      onSubmit={(event) => void submit(event)}
      onChange={() => setDuplicates(undefined)}
    >
      <h2>{t(food ? "food.edit" : "food.add")}</h2>
      <fieldset className="form-stack" disabled={busy}>
        <div className="form-grid">
          {words.map((key) => (
            <Field
              key={key}
              name={key}
              label={t(labels[key])}
              defaultValue={food?.[key] ?? ""}
              maxLength={key === "brand" ? 100 : 120}
              required={key === "name"}
            />
          ))}
        </div>
        <Field
          name="description"
          label={t("food.description")}
          defaultValue={food?.description ?? ""}
          maxLength={1000}
        />
        <div className="form-grid">
          <Select
            name="category_id"
            label={t("food.category")}
            defaultValue={food?.category_id ?? "other"}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {i18n.language === "nl" ? category.name_nl : category.name_en}
              </option>
            ))}
          </Select>
          <Select
            name="basis"
            label={t("food.basis")}
            defaultValue={food?.basis ?? "g"}
          >
            {["g", "ml"].map((unit) => (
              <option value={unit} key={unit}>
                {t("food.per100", { unit })}
              </option>
            ))}
          </Select>
        </div>
        <p className="muted">{t("food.blankNutrients")}</p>
        <div className="form-grid nutrition-fields">
          {nutrientKeys.map((key) => (
            <Field
              key={key}
              label={t("food." + key)}
              name={key}
              inputMode="decimal"
              defaultValue={food?.[key] ?? ""}
            />
          ))}
        </div>
        {area.map(({ key, help, value }) => (
          <div className="field" key={key}>
            <label htmlFor={"food-" + key}>{t("food." + key)}</label>
            <textarea
              name={key}
              id={"food-" + key}
              rows={2}
              defaultValue={value}
              aria-describedby={key + "-help"}
            />
            <span className="muted" id={key + "-help"}>
              {t(help)}
            </span>
          </div>
        ))}
      </fieldset>
      {(problem || commit.isError) && (
        <Notice tone="error">{t(problem || "common.error")}</Notice>
      )}
      {duplicates && (
        <div className="form-stack">
          <Notice>{t("food.pendingDuplicates")}</Notice>
          <ul className="duplicate-foods">
            {duplicates.foods.map((entry) => (
              <li key={entry.id}>
                {entry.name}
                {entry.brand && " · " + entry.brand}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="actions">
        {duplicates ? (
          <Button
            onClick={() => commit.mutate(duplicates.values)}
            disabled={busy}
          >
            {t("food.saveAnyway")}
          </Button>
        ) : (
          <Button type="submit" disabled={busy}>
            {t(busy ? "common.saving" : "common.save")}
          </Button>
        )}
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {t("common.cancel")}
        </Button>
      </div>
    </form>
  );
}
