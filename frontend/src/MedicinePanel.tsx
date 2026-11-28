import { useEffect, useRef, useState } from "react";
import { useFieldArray, useFormContext } from "react-hook-form";
import { useQuery, useMutation } from "@tanstack/react-query";
import {
  Search,
  Upload,
  Plus,
  X,
  Pill,
  FileCheck2,
  LoaderCircle,
} from "lucide-react";
import { api } from "./api";
import type { Product, Identification, Medicine } from "./types";
import type { FormValues } from "./Workspace";

export const blankIngredient = () => ({
  name: "",
  salt: "",
  strength: "",
  unit: "mg",
  per: "1",
  basis: "unit",
});
export const blankMedicine = () => ({
  name: "",
  ingredients: [blankIngredient()],
  form: "",
  route: "",
  release: "",
  confirmed: false,
  product_id: null,
});

export function editableMedicine(m: Medicine) {
  return {
    product_id: m.product_id || null,
    name: m.name,
    form: m.form || "",
    route: m.route || "",
    release: m.release || "",
    confirmed: false,
    ingredients: m.ingredients.map((c) => ({
      ...c,
      salt: c.salt || "",
      strength: c.strength == null ? "" : String(c.strength),
      unit: c.unit || "",
      per: String(c.per),
    })),
  };
}

export default function MedicinePanel({
  side,
}: {
  side: "prescribed" | "alternative";
}) {
  const {
    register,
    control,
    setValue,
    watch,
    formState: { errors },
  } = useFormContext<FormValues>();
  const { fields, append, remove, replace } = useFieldArray({
    control,
    name: `${side}.ingredients`,
  });
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [preview, setPreview] = useState("");
  const [fileError, setFileError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const extractionVersion = useRef(0);
  const productId = watch(`${side}.product_id`);
  const title =
    side === "prescribed" ? "Prescribed medicine" : "Proposed alternative";
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search), 300);
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(
    () => () => {
      extractionVersion.current++;
    },
    [],
  );
  const results = useQuery({
    queryKey: ["medicines", debounced],
    queryFn: () =>
      api<{ items: Product[]; total: number }>(
        `/api/v1/medicines/search?q=${encodeURIComponent(debounced)}&page_size=6`,
      ),
    enabled: debounced.length >= 2,
  });
  const extraction = useMutation({
    mutationFn: async ({ file, version }: { file: File; version: number }) => {
      const body = new FormData();
      body.append("file", file);
      return {
        data: await api<Identification>("/api/v1/medicines/identify", {
          method: "POST",
          body,
        }),
        version,
      };
    },
  });
  const extractionData =
    extraction.data?.version === extractionVersion.current
      ? extraction.data.data
      : undefined;
  function select(m: Medicine) {
    const value = editableMedicine(m);
    setValue(side, value);
    replace(value.ingredients);
    setSearch("");
  }
  function changed() {
    setValue(`${side}.confirmed`, false);
  }
  function fileSelected(file?: File) {
    if (!file) return;
    setFileError("");
    extraction.reset();
    extractionVersion.current++;
    if (
      !["image/png", "image/jpeg", "image/webp"].includes(file.type) ||
      file.size > 5 * 1024 * 1024
    ) {
      setFileError("Choose a PNG, JPEG or WebP image up to 5 MB.");
      return;
    }
    setPreview(URL.createObjectURL(file));
    setValue(`${side}.confirmed`, false);
    extraction.mutate({ file, version: extractionVersion.current });
  }
  return (
    <section className="medicine-panel card" aria-label={title}>
      <div className="panel-heading">
        <span className={`number-icon ${side === "alternative" ? "blue" : ""}`}>
          <Pill size={21} />
        </span>
        <div>
          <span className="eyebrow">
            {side === "prescribed"
              ? "01 · YOUR PRESCRIPTION"
              : "02 · THE REPLACEMENT"}
          </span>
          <h2>{title}</h2>
        </div>
      </div>
      <label className="field search-field">
        Search the catalogue
        <div className="input-icon">
          <Search size={17} />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search a name or ingredient"
            aria-label={`Search ${title.toLowerCase()}`}
          />
        </div>
      </label>
      {search.length >= 2 && (
        <div className="search-results" aria-live="polite">
          {results.isFetching ? (
            <p>Searching catalogue…</p>
          ) : results.isError ? (
            <p role="alert">
              Catalogue unavailable. You can enter the label manually.
            </p>
          ) : results.data?.items.length ? (
            results.data.items.map((p) => (
              <button
                type="button"
                key={p.product_id}
                onClick={() => select(p)}
              >
                <span>
                  {p.name}
                  <small>
                    {p.ingredients
                      .map((c) => `${c.name} ${c.strength} ${c.unit}`)
                      .join(" + ")}
                  </small>
                </span>
                <span className="badge">
                  {p.synthetic ? "DEMO" : "CATALOGUE"}
                </span>
              </button>
            ))
          ) : (
            <p>No catalogue matches. Enter the exact details below.</p>
          )}
        </div>
      )}
      <div className="or-divider">
        <span>or upload the packaging</span>
      </div>
      <div
        className="upload-zone"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          fileSelected(e.dataTransfer.files[0]);
        }}
      >
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/webp"
          className="sr-only"
          aria-label={`Upload ${title.toLowerCase()}`}
          onChange={(e) => fileSelected(e.target.files?.[0])}
        />
        {preview ? (
          <div className="preview-row">
            <img src={preview} alt={`${title} uploaded packaging`} />
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setPreview("");
                extractionVersion.current++;
                extraction.reset();
                if (input.current) input.current.value = "";
              }}
            >
              Remove image <X size={14} />
            </button>
          </div>
        ) : (
          <Upload size={23} />
        )}
        <button
          type="button"
          className="text-button"
          onClick={() => input.current?.click()}
        >
          {preview ? "Replace image" : "Choose image"}{" "}
          <span className="muted">or drag it here</span>
        </button>
        <small>PNG, JPG or WebP · up to 5 MB</small>
      </div>
      {(fileError || extraction.isError) && (
        <p className="error" role="alert">
          {fileError ||
            "Image extraction failed. Please try again or enter the details manually."}
        </p>
      )}
      {extraction.isPending && (
        <p className="loading" role="status">
          <LoaderCircle className="spin" size={16} /> Reading the label…
        </p>
      )}
      {extractionData && (
        <div className="ocr-review">
          <strong>Review extracted information</strong>
          <p>{extractionData.message}</p>
          {extractionData.text && (
            <details>
              <summary>
                Extracted text · {Math.round(extractionData.confidence * 100)}%
                OCR confidence
              </summary>
              <p className="ocr-text">{extractionData.text}</p>
            </details>
          )}
          {extractionData.extracted && (
            <button
              type="button"
              className="button secondary small"
              onClick={() => select(extractionData.extracted!)}
            >
              Use extracted draft
            </button>
          )}
          {extractionData.candidates.map((c) => (
            <button
              className="candidate"
              type="button"
              key={c.product_id}
              onClick={() => select(c)}
            >
              Review possible match: {c.name}
            </button>
          ))}
        </div>
      )}
      <p className="microcopy">
        Remove names, addresses and other personal identifiers before uploading
        a prescription. Images are processed temporarily.
      </p>
      <div className="details-heading">
        <h3>Check the label details</h3>
        {productId?.startsWith("demo") && (
          <span className="badge">SYNTHETIC DEMO</span>
        )}
        <button
          className="text-button"
          type="button"
          onClick={() => {
            setValue(side, blankMedicine());
            replace([blankIngredient()]);
          }}
        >
          Clear details
        </button>
      </div>
      <div onChange={changed}>
        <label className="field">
          Brand / product name
          <input
            {...register(`${side}.name`)}
            placeholder="Exactly as printed on the pack"
          />
        </label>
        {errors[side]?.name && <p className="error">Enter the product name.</p>}
        <div className="ingredient-heading">
          <span>Active ingredients</span>
          <button
            type="button"
            className="text-button"
            disabled={fields.length >= 12}
            onClick={() => {
              append(blankIngredient());
              changed();
            }}
          >
            <Plus size={14} /> Add ingredient
          </button>
        </div>
        {fields.map((field, index) => (
          <div className="ingredient" key={field.id}>
            <div className="ingredient-top">
              <label className="field">
                Ingredient name
                <input
                  {...register(`${side}.ingredients.${index}.name`)}
                  placeholder="e.g. paracetamol"
                />
              </label>
              {fields.length > 1 && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove ingredient ${index + 1}`}
                  onClick={() => {
                    remove(index);
                    changed();
                  }}
                >
                  <X size={17} />
                </button>
              )}
            </div>
            <div className="field-grid three">
              <label className="field">
                Strength
                <input
                  {...register(`${side}.ingredients.${index}.strength`)}
                  inputMode="decimal"
                  placeholder="e.g. 500"
                />
              </label>
              <label className="field">
                Unit
                <select {...register(`${side}.ingredients.${index}.unit`)}>
                  <option value="">Unknown</option>
                  {["mg", "g", "mcg", "IU", "mmol", "%"].map((u) => (
                    <option key={u}>{u}</option>
                  ))}
                </select>
              </label>
              <label className="field">
                Salt / chemical form
                <input
                  {...register(`${side}.ingredients.${index}.salt`)}
                  placeholder="Unknown"
                />
              </label>
            </div>
            <details className="concentration">
              <summary>Concentration / quantity basis</summary>
              <div className="field-grid">
                <label className="field">
                  Per quantity
                  <input
                    {...register(`${side}.ingredients.${index}.per`)}
                    inputMode="decimal"
                  />
                </label>
                <label className="field">
                  Basis
                  <select {...register(`${side}.ingredients.${index}.basis`)}>
                    <option value="unit">tablet / capsule / unit</option>
                    <option value="ml">mL</option>
                    <option value="g">g</option>
                  </select>
                </label>
              </div>
            </details>
          </div>
        ))}
        {errors[side]?.ingredients && (
          <p className="error" role="alert">
            Check ingredient names and positive numeric strengths. Leave unknown
            strength blank.
          </p>
        )}
        <div className="field-grid three">
          <label className="field">
            Dosage form
            <select {...register(`${side}.form`)}>
              <option value="">Unknown</option>
              {[
                "tablet",
                "capsule",
                "solution",
                "suspension",
                "cream",
                "injection",
                "inhaler",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Route
            <select {...register(`${side}.route`)}>
              <option value="">Unknown</option>
              {[
                "oral",
                "topical",
                "intravenous",
                "intramuscular",
                "inhaled",
                "ophthalmic",
              ].map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
          <label className="field">
            Release type
            <select {...register(`${side}.release`)}>
              <option value="">Unknown</option>
              <option value="immediate">Immediate</option>
              <option value="extended">Extended / sustained</option>
              <option value="delayed">Delayed</option>
            </select>
          </label>
        </div>
      </div>
      <label className="confirmation">
        <input type="checkbox" {...register(`${side}.confirmed`)} />
        <span>
          <FileCheck2 size={17} /> I have reviewed these details against the
          label.<small>Leave anything you cannot verify as unknown.</small>
        </span>
      </label>
      {errors[side]?.confirmed && (
        <p className="error">Confirm these details before comparing.</p>
      )}
    </section>
  );
}
