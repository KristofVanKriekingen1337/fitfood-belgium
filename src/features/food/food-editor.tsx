import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Select } from "@/shared/ui";
import { saveFood, searchFoods } from "./api";
import { asDecimal, foodInput, nutrientKeys, safeUrl } from "./model";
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
  const rows = (name: string) =>
    data.getAll(name).map((value) => String(value).trim());
  const nutrients = Object.fromEntries(
    nutrientKeys.map((key) => [key, asDecimal(text(key))]),
  );
  const amounts = rows("sizeAmount");
  const servings = rows("sizeName")
    .map((name, index) => ({ name, quantity: asDecimal(amounts[index] ?? "") }))
    .filter(({ name, quantity }) => name || quantity !== null);
  const retailers = rows("retailer");
  const links = rows("url")
    .map((url, index) => ({
      retailer: retailers[index] || (safeUrl(url) ? new URL(url).hostname : ""),
      url,
    }))
    .filter(({ url }) => url);
  const barcodes = splitRows(text("barcodes")).map((row) =>
    row.replace(/\s/g, ""),
  );
  return foodInput.safeParse({
    name: text("name"),
    name_en: text("name_en") || null,
    name_nl: text("name_nl") || null,
    brand: text("brand") || null,
    description: text("description") || null,
    category_id: text("category_id"),
    basis: text("basis"),
    barcodes: [...new Set(barcodes)],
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

const optionErrors: Record<string, string> = {
  servings: "food.invalidServing",
  barcodes: "food.invalidBarcode",
  links: "food.invalidLink",
};

export function FoodEditor({ id, categories, food, barcode, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const [problem, setProblem] = useState("");
  const [checking, setChecking] = useState(false);
  const [basis, setBasis] = useState<FoodInput["basis"]>(food?.basis ?? "g");
  const [sizeRows, setSizeRows] = useState(() =>
    Array.from(
      { length: Math.max(1, food?.servings.length ?? 0) },
      (_, index) => index,
    ),
  );
  const [linkRows, setLinkRows] = useState(() =>
    Array.from(
      { length: Math.max(1, food?.links.length ?? 0) },
      (_, index) => index,
    ),
  );
  const nextRow = useRef(Math.max(sizeRows.length, linkRows.length));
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
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");
    const parsed = formValues(new FormData(event.currentTarget));
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setProblem(
        issue?.message === "food.invalidFats"
          ? "food.invalidFats"
          : (optionErrors[String(issue?.path[0])] ?? "food.invalidFood"),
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
            value={basis}
            onChange={(event) =>
              setBasis(event.target.value === "ml" ? "ml" : "g")
            }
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
        <fieldset className="form-stack">
          <legend>{t("food.servings")}</legend>
          <p className="muted">{t("food.servingHelp")}</p>
          {sizeRows.map((row, index) => (
            <div className="form-stack" key={row}>
              <div className="form-grid">
                <Field
                  name="sizeName"
                  label={t("food.sizeName")}
                  defaultValue={food?.servings[row]?.name}
                  maxLength={60}
                />
                <Field
                  name="sizeAmount"
                  label={t(basis === "ml" ? "food.milliliters" : "food.grams")}
                  inputMode="decimal"
                  defaultValue={food?.servings[row]?.quantity}
                />
              </div>
              <div className="actions">
                <Button
                  variant="ghost"
                  aria-label={t("food.removeSizeAt", { index: index + 1 })}
                  onClick={() => {
                    setSizeRows(sizeRows.filter((item) => item !== row));
                    setDuplicates(undefined);
                  }}
                >
                  {t("food.removeSize")}
                </Button>
              </div>
            </div>
          ))}
          <div className="actions">
            <Button
              variant="outline"
              disabled={sizeRows.length >= 20}
              onClick={() => {
                const row = nextRow.current++;
                setSizeRows([...sizeRows, row]);
              }}
            >
              {t("food.addSize")}
            </Button>
          </div>
        </fieldset>
        <div className="field">
          <label htmlFor="food-barcodes">{t("food.barcodesOptional")}</label>
          <textarea
            name="barcodes"
            id="food-barcodes"
            rows={2}
            defaultValue={food?.barcodes.join("\n") ?? barcode}
            aria-describedby="barcodes-help"
          />
          <span className="muted" id="barcodes-help">
            {t("food.barcodeHelp")}
          </span>
        </div>
        <fieldset className="form-stack">
          <legend>{t("food.links")}</legend>
          {linkRows.map((row, index) => (
            <div className="form-stack" key={row}>
              <div className="form-grid">
                <Field
                  name="url"
                  label={t("food.urlOptional")}
                  inputMode="url"
                  maxLength={500}
                  defaultValue={food?.links[row]?.url}
                />
                <Field
                  name="retailer"
                  label={t("food.retailerOptional")}
                  maxLength={80}
                  defaultValue={food?.links[row]?.retailer}
                />
              </div>
              <div className="actions">
                <Button
                  variant="ghost"
                  aria-label={t("food.removeLinkAt", { index: index + 1 })}
                  onClick={() => {
                    setLinkRows(linkRows.filter((item) => item !== row));
                    setDuplicates(undefined);
                  }}
                >
                  {t("food.removeLink")}
                </Button>
              </div>
            </div>
          ))}
          <div className="actions">
            <Button
              variant="outline"
              disabled={linkRows.length >= 12}
              onClick={() => {
                const row = nextRow.current++;
                setLinkRows([...linkRows, row]);
              }}
            >
              {t("food.addLink")}
            </Button>
          </div>
        </fieldset>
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
