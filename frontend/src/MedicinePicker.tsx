import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Search, Check, Pill } from "lucide-react";
import { api } from "./api";
import type { Medicine, Product, Component } from "./types";
import DocumentUpload, { type DocumentReading } from "./DocumentUpload";

export const blankMedicine = (name = ""): Medicine => ({
  name,
  ingredients: [],
  form: null,
  route: null,
  release: null,
  confirmed: false,
});
export type PickerState = {
  medicine: Medicine;
  query: string;
  candidates: Product[] | null;
  document: DocumentReading | null;
  selected: boolean;
};
export const blankPicker = (): PickerState => ({
  medicine: blankMedicine(),
  query: "",
  candidates: null,
  document: null,
  selected: false,
});
export function medicineOnly(product: Medicine): Medicine {
  return {
    product_id: product.product_id,
    name: product.name,
    ingredients: product.ingredients.map((c) => ({ ...c })),
    form: product.form,
    route: product.route,
    release: product.release,
    confirmed: false,
  };
}

export default function MedicinePicker({
  value,
  onChange,
  cloudAvailable,
  id,
  preferDocuments = false,
}: {
  value: PickerState;
  onChange: (value: PickerState) => void;
  cloudAvailable: boolean;
  id: string;
  preferDocuments?: boolean;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const version = useRef(0),
    latest = useRef(value);
  latest.current = value;
  useEffect(() => {
    if (value.selected || value.query.trim().length < 2) return;
    const timer = setTimeout(() => { void lookup(value.query); }, 450);
    return () => clearTimeout(timer);
  }, [value.query, value.selected]);
  useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  function update(next: Partial<PickerState>) {
    onChange({ ...latest.current, ...next });
  }
  function edit(next: Partial<Medicine>) {
    update({ medicine: { ...value.medicine, ...next, confirmed: false } });
  }
  async function lookup(name: string) {
    if (name.trim().length < 2) return;
    const request = ++version.current;
    setBusy(true);
    setError(false);
    try {
      const result = await api<{ candidates: Product[] }>(
        "/api/v1/medicines/resolve",
        { method: "POST", body: JSON.stringify({ name: name.trim() }) },
      );
      if (request === version.current)
        update({ candidates: result.candidates });
    } catch {
      if (request === version.current) setError(true);
    } finally {
      if (request === version.current) setBusy(false);
    }
  }
  function select(medicine: Medicine) {
    version.current++;
    setBusy(false);
    setError(false);
    update({ medicine: medicineOnly(medicine), selected: true });
  }
  const uploader = (
    <DocumentUpload
      cloudAvailable={cloudAvailable}
      result={value.document}
      onResult={(document) => update({ document })}
      onName={(name) => {
        version.current++;
        update({ query: name, candidates: null });
        void lookup(name);
        document.getElementById(`${id}-name`)?.focus();
      }}
    />
  );
  return (
    <div className="medicine-picker">
      {!value.selected && (
        <>
          {preferDocuments && uploader}
          <label htmlFor={`${id}-name`}>{t("name")}</label>
          <p className="help" id={`${id}-help`}>
            {t("nameHelp")}
          </p>
          <div className="search-row">
            <input
              id={`${id}-name`}
              aria-describedby={`${id}-help`}
              autoComplete="off"
              maxLength={120}
              value={value.query}
              onChange={(e) => {
                version.current++;
                setBusy(false);
                setError(false);
                update({ query: e.target.value, candidates: null });
              }}
            />
            <button
              type="button"
              disabled={busy || value.query.trim().length < 2}
              onClick={() => void lookup(value.query)}
            >
              <Search size={20} />
              {t(busy ? "searching" : "search")}
            </button>
          </div>
          {error && (
            <p className="notice warning" role="alert">
              {t("error")}
            </p>
          )}
          {value.candidates && (
            <section className="candidate-list">
              <h3>{t(value.candidates.length ? "candidates" : "noMatch")}</h3>
              {value.candidates.map((product) => (
                <button
                  type="button"
                  className="candidate"
                  key={product.product_id}
                  onClick={() => select(product)}
                >
                  <Pill />
                  <span>
                    <strong dir="auto">{product.name}</strong>
                    <span>
                      {product.ingredients
                        .map((c) => `${c.strength ?? "?"} ${c.unit ?? ""}`)
                        .join(" + ")}{" "}
                      · {t("manufacturer")}:{" "}
                      {product.manufacturer || t("unknown")}
                    </span>
                    {product.synthetic && <small>{t("sample")}</small>}
                  </span>
                </button>
              ))}
            </section>
          )}
          {value.query.trim().length >= 2 && (
            <button
              className="name-only"
              type="button"
              onClick={() => select(blankMedicine(value.query.trim()))}
            >
              {t("useName")}: <b dir="auto">{value.query.trim()}</b>
            </button>
          )}
          {!preferDocuments && uploader}
        </>
      )}
      {value.selected && (
        <section className="selected-card">
          <span className="eyebrow">
            <Check size={16} />
            {t("selected")}
          </span>
          <h3 dir="auto">{value.medicine.name}</h3>
          {value.medicine.ingredients.length ? (
            <p dir="auto">
              {value.medicine.ingredients
                .map((c) => `${c.name} ${c.strength ?? "?"} ${c.unit ?? ""}`)
                .join(" + ")}
            </p>
          ) : (
            <p className="notice">{t("noMatch")}</p>
          )}
          {value.medicine.product_id?.startsWith("demo-") && (
            <p className="sample-badge">{t("sample")}</p>
          )}
          <button
            type="button"
            onClick={() =>
              update({
                selected: false,
                medicine: { ...value.medicine, confirmed: false },
              })
            }
          >
            {t("change")}
          </button>
          <details className="technical">
            <summary>{t("details")}</summary>
            <p className="help">{t("review_readings")}</p>
            <label>
              {t("name")}
              <input
                maxLength={160}
                value={value.medicine.name}
                onChange={(e) => edit({ name: e.target.value })}
              />
            </label>
            {value.medicine.ingredients.map((component, index) => {
              const change = (part: Partial<Component>) =>
                edit({
                  ingredients: value.medicine.ingredients.map((c, i) =>
                    i === index ? { ...c, ...part } : c,
                  ),
                });
              return (
                <fieldset key={index}>
                  <legend>
                    {t("ingredient")} {index + 1}
                  </legend>
                  <div className="field-grid">
                    <label>
                      {t("ingredient")}
                      <input
                        maxLength={120}
                        value={component.name}
                        onChange={(e) => change({ name: e.target.value })}
                      />
                    </label>
                    <label>
                      {t("salt")}
                      <input
                        maxLength={120}
                        value={component.salt ?? ""}
                        onChange={(e) =>
                          change({ salt: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      {t("strength")}
                      <input
                        type="number"
                        min="0.000001"
                        max="1000000"
                        step="any"
                        value={component.strength ?? ""}
                        onChange={(e) =>
                          change({ strength: e.target.value || null })
                        }
                      />
                    </label>
                    <label>
                      {t("unit")}
                      <select
                        aria-label={t("unit")}
                        value={component.unit ?? ""}
                        onChange={(e) =>
                          change({ unit: e.target.value || null })
                        }
                      >
                        <option value="">{t("unknown")}</option>
                        {["mg", "g", "mcg", "IU", "mmol", "%"].map((u) => (
                          <option key={u}>{u}</option>
                        ))}
                      </select>
                    </label>
                    <label>
                      {t("per")}
                      <input
                        type="number"
                        min="0.000001"
                        max="1000000"
                        step="any"
                        value={component.per}
                        onChange={(e) => change({ per: e.target.value })}
                      />
                    </label>
                    <label>
                      {t("basis")}
                      <select
                        aria-label={t("basis")}
                        value={component.basis}
                        onChange={(e) => change({ basis: e.target.value })}
                      >
                        <option value="unit">{t("unit")}</option>
                        <option>ml</option>
                        <option>g</option>
                      </select>
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      edit({
                        ingredients: value.medicine.ingredients.filter(
                          (_, i) => i !== index,
                        ),
                      })
                    }
                  >
                    {t("remove")}
                  </button>
                </fieldset>
              );
            })}
            <button
              type="button"
              disabled={value.medicine.ingredients.length >= 12}
              onClick={() =>
                edit({
                  ingredients: [
                    ...value.medicine.ingredients,
                    {
                      name: "",
                      salt: null,
                      strength: null,
                      unit: null,
                      per: 1,
                      basis: "unit",
                    },
                  ],
                })
              }
            >
              {t("addIngredient")}
            </button>
            <div className="field-grid">
              {(["form", "route", "release"] as const).map((key) => (
                <label key={key}>
                  {t(key)}
                  <select
                    aria-label={t(key)}
                    value={value.medicine[key] ?? ""}
                    onChange={(e) => edit({ [key]: e.target.value || null })}
                  >
                    <option value="">{t("unknown")}</option>
                    {{
                      form: ["tablet", "capsule", "liquid"],
                      route: ["oral", "topical"],
                      release: ["immediate", "extended"],
                    }[key].map((v) => (
                      <option key={v} value={v}>
                        {t(v)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </details>
          <label className="check-label confirmation">
            <input
              type="checkbox"
              checked={value.medicine.confirmed}
              onChange={(e) =>
                update({
                  medicine: { ...value.medicine, confirmed: e.target.checked },
                })
              }
            />
            {t("confirm")}
          </label>
        </section>
      )}
    </div>
  );
}
