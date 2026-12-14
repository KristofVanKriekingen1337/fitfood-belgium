import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef, useState, useLayoutEffect, useEffect } from "react";
import type { FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button, Field, Notice, Select } from "@/shared/ui";
import { saveFood, searchFoods } from "./api";
import { Plus, Save, X, Info, Trash2, Undo2 } from "lucide-react";
import { categoryName } from "./format";
import { FoodPreview } from "./food-display";
import type { CatalogKey } from "./model";
import {
  asDecimal,
  foodInput,
  nutrientKeys,
  catalogKeys,
  extraKeys,
  portionValue,
} from "./model";
import type { Food, FoodCategory, FoodInput } from "./model";

type Props = {
  id: string;
  categories: FoodCategory[];
  food?: Food;
  barcode?: string;
  onClose: (saved?: boolean) => void;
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
    catalogKeys.map((key) => [key, asDecimal(text(key))]),
  );
  const amounts = rows("sizeAmount");
  const servings = rows("sizeName")
    .map((name, index) => ({
      index,
      name,
      quantity: asDecimal(amounts[index] ?? ""),
    }))
    .filter(({ name, quantity }) => name || quantity !== null);
  const retailers = rows("retailer");
  const links = rows("url")
    .map((url, index) => ({
      index,
      retailer: retailers[index] ?? "",
      url,
    }))
    .filter(({ url, retailer }) => url || retailer);
  const barcodes = splitRows(text("barcodes")).map((row) =>
    row.replace(/\s/g, ""),
  );
  const parsed = foodInput.safeParse({
    name: text("name"),
    name_en: text("name_en") || null,
    name_nl: text("name_nl") || null,
    brand: text("brand") || null,
    description: text("description") || null,
    category_id: text("category_id"),
    basis: text("basis"),
    reference_amount: asDecimal(text("reference_amount")),
    barcodes: [...new Set(barcodes)],
    servings,
    links,
    ...nutrients,
  });
  return { parsed, servings, links };
}

const labels = {
  name: "food.name",
  brand: "food.brand",
  name_en: "food.nameEn",
  name_nl: "food.nameNl",
};

const optionErrors: Record<string, string> = {
  name: "food.invalidName",
  category_id: "food.choose",
  reference_amount: "food.invalidReference",
  servings: "food.invalidServing",
  barcodes: "food.invalidBarcode",
  links: "food.invalidLink",
};

export function FoodEditor({ id, categories, food, barcode, onClose }: Props) {
  const { t, i18n } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const form = useRef<HTMLFormElement>(null);
  const dirty = useRef(false);
  const discardDialog = useRef<HTMLDialogElement>(null);
  const resumeNavigation = useRef(false);
  const [preview, setPreview] = useState(() => new FormData());
  const [invalid, setInvalid] = useState("");
  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    setPreview(new FormData(form.current!));
    return () => modal.close();
  }, []);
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
      onClose(true);
    },
  });
  const busy = checking || commit.isPending;
  useEffect(() => {
    const url = location.href;
    const editorState = history.state;
    const warn = (event: BeforeUnloadEvent) => {
      if (dirty.current) event.preventDefault();
    };
    function back(event: Event) {
      if (dirty.current && location.href !== url) {
        event.preventDefault();
        history.pushState(editorState, "", url);
        if (busy) return;
        resumeNavigation.current = true;
        discardDialog.current?.showModal();
      }
    }
    window.addEventListener("fitfood:before-history-change", back);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("fitfood:before-history-change", back);
      window.removeEventListener("beforeunload", warn);
    };
  }, [busy]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setProblem("");
    setInvalid("");
    const { parsed, servings, links } = formValues(
      new FormData(event.currentTarget),
    );
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      const key = String(issue?.path[0]);
      const position = Number(issue?.path[1] ?? 0);
      const field =
        key === "servings"
          ? issue?.path[2] === "quantity"
            ? "sizeAmount"
            : "sizeName"
          : key === "links"
            ? "url"
            : key;
      const index =
        key === "servings"
          ? servings[position]?.index
          : key === "links"
            ? links[position]?.index
            : undefined;
      setInvalid(field + (index ?? ""));
      setProblem(
        issue?.message === "food.invalidFats"
          ? "food.invalidFats"
          : (optionErrors[key] ?? "food.invalidNumber"),
      );
      const target = event.currentTarget.querySelectorAll<HTMLElement>(
        '[name="' + field + '"]',
      )[index ?? 0];
      const details = target?.closest("details");
      if (details) details.open = true;
      target?.focus();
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

  function cancel() {
    if (busy) return;
    if (!dirty.current) return onClose();
    resumeNavigation.current = false;
    discardDialog.current?.showModal();
  }
  function discard() {
    dirty.current = false;
    discardDialog.current?.close();
    onClose();
    if (resumeNavigation.current) history.back();
  }
  function changed() {
    dirty.current = true;
    setDuplicates(undefined);
    setProblem("");
    setInvalid("");
    commit.reset();
  }
  function nutrientField(key: CatalogKey) {
    return (
      <div key={key} className="nutrient-input">
        <Field
          name={key}
          label={
            t("food." + key) + " (" + (key === "kcal" ? "kcal" : "g") + ")"
          }
          inputMode="decimal"
          defaultValue={
            portionValue(food?.[key], food?.reference_amount ?? 100) ?? ""
          }
          error={invalid === key ? t(problem) : undefined}
        />
        {(key === "saturated" || key === "unsaturated") && (
          <details className="fat-info">
            <summary aria-label={t("food." + key) + " · " + t("food.fatHelp")}>
              <Info size={16} aria-hidden />
            </summary>
            <p>{t("food.fatHelp")}</p>
          </details>
        )}
      </div>
    );
  }
  return (
    <dialog
      ref={dialog}
      className="food-modal"
      aria-labelledby="food-editor-title"
      onCancel={(e) => {
        e.preventDefault();
        cancel();
      }}
    >
      <form
        ref={form}
        onSubmit={(event) => void submit(event)}
        noValidate
        onChange={(event) => {
          changed();
          setPreview(new FormData(event.currentTarget));
        }}
      >
        <header className="food-identity">
          <span className="catalog-symbol">
            <Plus size={32} aria-hidden />
          </span>
          <div>
            <h2 id="food-editor-title">{t(food ? "food.edit" : "food.add")}</h2>
            <p>{t("food.newHint")}</p>
          </div>
          <Button
            variant="outline"
            aria-label={t("food.close")}
            onClick={cancel}
            disabled={busy}
          >
            <X size={20} aria-hidden />
          </Button>
        </header>
        <div className="editor-body">
          <fieldset className="form-stack food-fields" disabled={busy}>
            <div className="label-grid">
              <Field
                name="name"
                label={t(labels.name)}
                defaultValue={food?.name}
                required
                maxLength={120}
                error={invalid === "name" ? t(problem) : undefined}
              />
              <Field
                name="brand"
                label={
                  t(labels.brand) +
                  " (" +
                  t("food.optional").toLowerCase() +
                  ")"
                }
                defaultValue={food?.brand ?? ""}
                maxLength={100}
              />
            </div>
            <Select
              name="category_id"
              label={t("food.category")}
              defaultValue={
                food?.category_id ??
                (categories.length === 1 ? categories[0]?.id : "")
              }
              required
              aria-invalid={invalid === "category_id"}
            >
              <option value="">{t("food.choose")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {categoryName(c, i18n.language)}
                </option>
              ))}
            </Select>
            {invalid === "category_id" && (
              <span className="field-error">{t(problem)}</span>
            )}
            <div className="label-grid reference-fields">
              <Field
                name="reference_amount"
                inputMode="decimal"
                label={t("food.reference")}
                required
                defaultValue={food?.reference_amount ?? 100}
                error={invalid === "reference_amount" ? t(problem) : undefined}
              />
              <Select
                name="basis"
                label={t("food.basis")}
                value={basis}
                onChange={(e) => setBasis(e.target.value === "ml" ? "ml" : "g")}
              >
                <option value="g">g</option>
                <option value="ml">ml</option>
              </Select>
            </div>
            <div className="label-macros">
              {nutrientKeys.map(nutrientField)}
            </div>
            <details className="food-fold">
              <summary>{t("food.extra")}</summary>
              <div className="label-macros">{extraKeys.map(nutrientField)}</div>
            </details>
            <details className="food-fold">
              <summary>{t("food.translations")}</summary>
              <div className="label-grid">
                {(["name_en", "name_nl"] as const).map((key) => (
                  <Field
                    key={key}
                    name={key}
                    label={t(labels[key])}
                    defaultValue={food?.[key] ?? ""}
                    maxLength={120}
                  />
                ))}
              </div>
              <Field
                name="description"
                label={t("food.description")}
                defaultValue={food?.description ?? ""}
                maxLength={1000}
              />
            </details>
            <fieldset className="form-stack">
              <legend>{t("food.servings")}</legend>
              <p className="muted">{t("food.servingHelp")}</p>
              {sizeRows.map((row, index) => (
                <div className="form-stack" key={row}>
                  <div className="label-grid">
                    <Field
                      name="sizeName"
                      error={
                        invalid === "sizeName" + index ? t(problem) : undefined
                      }
                      label={t("food.sizeName")}
                      defaultValue={food?.servings[row]?.name}
                      maxLength={60}
                    />
                    <Field
                      name="sizeAmount"
                      error={
                        invalid === "sizeAmount" + index
                          ? t(problem)
                          : undefined
                      }
                      label={t(
                        basis === "ml" ? "food.milliliters" : "food.grams",
                      )}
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
                        changed();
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
                    changed();
                    const row = nextRow.current++;
                    setSizeRows([...sizeRows, row]);
                  }}
                >
                  {t("food.addSize")}
                </Button>
              </div>
            </fieldset>
            <div className="field">
              <label htmlFor="food-barcodes">
                {t("food.barcodesOptional")}
              </label>
              <textarea
                name="barcodes"
                id="food-barcodes"
                rows={2}
                defaultValue={food?.barcodes.join("\n") ?? barcode}
                aria-invalid={invalid === "barcodes"}
                aria-describedby="barcodes-help"
              />
              <span
                className={invalid === "barcodes" ? "field-error" : "muted"}
                id="barcodes-help"
              >
                {invalid === "barcodes" && t(problem) + " "}
                {t("food.barcodeHelp")}
              </span>
            </div>
            <fieldset className="form-stack">
              <legend>{t("food.links")}</legend>
              {linkRows.map((row, index) => (
                <div className="form-stack" key={row}>
                  <div className="label-grid">
                    <Field
                      name="url"
                      error={invalid === "url" + index ? t(problem) : undefined}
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
                        changed();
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
                    changed();
                    const row = nextRow.current++;
                    setLinkRows([...linkRows, row]);
                  }}
                >
                  {t("food.addLink")}
                </Button>
              </div>
            </fieldset>
          </fieldset>
          <FoodPreview data={preview} categories={categories} />
        </div>
        <footer>
          {(problem || commit.isError) && (
            <Notice tone="error">{t(problem || "common.error")}</Notice>
          )}
          {duplicates && (
            <div>
              <Notice>{t("food.pendingDuplicates")}</Notice>
              <ul className="duplicate-foods">
                {duplicates.foods.map((entry) => (
                  <li key={entry.id}>
                    {entry.name} {entry.brand}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="actions">
            <Button variant="outline" onClick={cancel} disabled={busy}>
              {t("common.cancel")}
            </Button>
            {duplicates ? (
              <Button
                onClick={() => commit.mutate(duplicates.values)}
                disabled={busy}
              >
                {t(busy ? "common.saving" : "food.saveAnyway")}
              </Button>
            ) : (
              <Button type="submit" disabled={busy}>
                <Save size={18} aria-hidden />
                {t(busy ? "common.saving" : "food.saveFood")}
              </Button>
            )}
          </div>
        </footer>
      </form>
      <dialog
        ref={discardDialog}
        className="food-discard"
        aria-labelledby="discard-title"
        aria-describedby="discard-message"
        onCancel={(event) => event.stopPropagation()}
      >
        <span className="catalog-symbol">
          <Trash2 size={26} aria-hidden />
        </span>
        <h2 id="discard-title">{t("food.discard")}</h2>
        <p id="discard-message">{t("food.discardMessage")}</p>
        <div className="actions">
          <Button onClick={() => discardDialog.current?.close()}>
            <Undo2 size={18} aria-hidden />
            {t("food.keepEditing")}
          </Button>
          <Button variant="outline" onClick={discard}>
            {t("food.discardAction")}
          </Button>
        </div>
      </dialog>
    </dialog>
  );
}
