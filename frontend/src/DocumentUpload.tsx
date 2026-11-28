import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Camera, Upload, RotateCw, Scissors, FileText } from "lucide-react";
import { api } from "./api";
import type { Product } from "./types";

export type Reading = { value: string; confidence: number };
export type MedicineReading = {
  page: number;
  name: Reading;
  original_line: string;
  candidates: Product[];
  confirmed: false;
  strength: Reading | null;
  frequency: Reading | null;
  duration: Reading | null;
  food: Reading | null;
  dose: Reading | null;
};
export type DocumentReading = {
  kind: string;
  provider: string;
  handwriting_supported: boolean;
  pages: number;
  medicines: MedicineReading[];
  warnings: string[];
  status: string;
};
type Page = {
  id: number;
  file: File;
  original: File;
  url: string;
  crop: number;
};

export default function DocumentUpload({
  onName,
  cloudAvailable,
  result,
  onResult,
}: {
  onName: (name: string) => void;
  cloudAvailable: boolean;
  result: DocumentReading | null;
  onResult: (result: DocumentReading | null) => void;
}) {
  const { t } = useTranslation();
  const [pages, setPages] = useState<Page[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const camera = useRef<HTMLInputElement>(null),
    gallery = useRef<HTMLInputElement>(null);
  const replacementInput = useRef<HTMLInputElement>(null),
    replacing = useRef<number | null>(null);
  const currentPages = useRef<Page[]>([]),
    generation = useRef(0),
    request = useRef<AbortController | null>(null);
  useEffect(() => {
    currentPages.current = pages;
  }, [pages]);
  useEffect(
    () => () => {
      generation.current++;
      request.current?.abort();
      currentPages.current.forEach((p) => URL.revokeObjectURL(p.url));
    },
    [],
  );
  function changed() {
    generation.current++;
    request.current?.abort();
    setBusy(false);
    onResult(null);
    setError("");
    setConsent(false);
  }
  function replace(file: File | undefined) {
    if (!file || replacing.current === null) return;
    if (
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp", "application/pdf"].includes(
        file.type,
      )
    ) {
      setError("fileError");
      return;
    }
    const existing = pages.find((p) => p.id === replacing.current);
    if (!existing) return;
    changed();
    URL.revokeObjectURL(existing.url);
    setPages((previous) =>
      previous.map((p) =>
        p.id === existing.id
          ? {
              ...p,
              file,
              original: file,
              url: URL.createObjectURL(file),
              crop: 0,
            }
          : p,
      ),
    );
    replacing.current = null;
  }
  function add(files: FileList | null) {
    if (!files) return;
    const list = Array.from(files);
    if (
      list.length + pages.length > 4 ||
      list.some(
        (f) =>
          f.size > 5 * 1024 * 1024 ||
          ![
            "image/jpeg",
            "image/png",
            "image/webp",
            "application/pdf",
          ].includes(f.type),
      )
    ) {
      setError("fileError");
      return;
    }
    changed();
    setPages((prev) => [
      ...prev,
      ...list.map((file, i) => ({
        id: Date.now() + i,
        file,
        original: file,
        url: URL.createObjectURL(file),
        crop: 0,
      })),
    ]);
  }
  async function edit(page: Page, action: "rotate" | "crop" | "reset") {
    const version = ++generation.current;
    setError("");
    request.current?.abort();
    onResult(null);
    setBusy(true);
    try {
      let file = page.original;
      if (action !== "reset") {
        const bitmap = await createImageBitmap(page.file, {
          imageOrientation: "from-image",
        });
        const canvas = document.createElement("canvas");
        const crop = action === "crop" ? page.crop / 100 : 0;
        const w = bitmap.width * (1 - 2 * crop),
          h = bitmap.height * (1 - 2 * crop);
        canvas.width = action === "rotate" ? h : w;
        canvas.height = action === "rotate" ? w : h;
        const context = canvas.getContext("2d");
        if (!context) throw new Error();
        if (action === "rotate") {
          context.translate(canvas.width, 0);
          context.rotate(Math.PI / 2);
        }
        context.drawImage(
          bitmap,
          bitmap.width * crop,
          bitmap.height * crop,
          w,
          h,
          0,
          0,
          w,
          h,
        );
        bitmap.close();
        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error())),
            "image/jpeg",
            0.92,
          ),
        );
        file = new File([blob], "edited-photo.jpg", { type: "image/jpeg" });
        if (file.size > 5 * 1024 * 1024) throw new Error();
      }
      if (version !== generation.current) return;
      const url = URL.createObjectURL(file);
      URL.revokeObjectURL(page.url);
      setPages((prev) =>
        prev.map((p) => (p.id === page.id ? { ...p, file, url, crop: 0 } : p)),
      );
    } catch {
      if (version === generation.current) setError("error");
    } finally {
      if (version === generation.current) setBusy(false);
    }
  }
  async function read() {
    const version = ++generation.current;
    const controller = new AbortController();
    request.current = controller;
    const timer = setTimeout(() => controller.abort(), 160000);
    setBusy(true);
    setError("");
    onResult(null);
    const form = new FormData();
    pages.forEach((p) => form.append("files", p.file));
    form.append("cloud_consent", String(consent));
    try {
      const result = await api<DocumentReading>("/api/v1/documents/recognize", {
        method: "POST",
        body: form,
        signal: controller.signal,
      });
      if (generation.current === version) {
        onResult(result);
        setConsent(false);
      }
    } catch {
      if (generation.current === version) setError("error");
    } finally {
      clearTimeout(timer);
      if (generation.current === version) setBusy(false);
    }
  }
  return (
    <section className="document-upload" aria-busy={busy}>
      <input
        ref={replacementInput}
        aria-label={t("replacePage")}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        hidden
        onChange={(e) => {
          replace(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      <div className="upload-actions">
        <button
          type="button"
          onClick={() => camera.current?.click()}
          disabled={busy}
        >
          <Camera />
          {t("camera")}
        </button>
        <button
          type="button"
          onClick={() => gallery.current?.click()}
          disabled={busy}
        >
          <Upload />
          {t("gallery")}
        </button>
      </div>
      <input
        ref={camera}
        aria-label={t("camera")}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={gallery}
        aria-label={t("gallery")}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
      <p className="help">{t("uploadHelp")}</p>
      {!!pages.length && (
        <div className="page-list">
          {pages.map((page, i) => (
            <article className="page-preview" key={page.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  replacing.current = page.id;
                  replacementInput.current?.click();
                }}
              >
                {t("replacePage")}
              </button>
              <strong>{t("page", { n: i + 1 })}</strong>
              {page.file.type === "application/pdf" ? (
                <p>
                  <FileText />
                  {page.file.name}
                </p>
              ) : (
                <img src={page.url} alt={t("page", { n: i + 1 })} />
              )}
              <div className="button-row">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    changed();
                    URL.revokeObjectURL(page.url);
                    setPages((prev) => prev.filter((p) => p.id !== page.id));
                  }}
                >
                  {t("remove")}
                </button>
                {page.file.type !== "application/pdf" && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void edit(page, "rotate")}
                    >
                      <RotateCw size={18} />
                      {t("rotate")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void edit(page, "reset")}
                    >
                      {t("resetPhoto")}
                    </button>
                  </>
                )}
              </div>
              {page.file.type !== "application/pdf" && (
                <details>
                  <summary>{t("crop")}</summary>
                  <label>
                    {t("cropHelp")}
                    <input
                      type="range"
                      min="0"
                      max="35"
                      step="1"
                      value={page.crop}
                      disabled={busy}
                      onChange={(e) =>
                        setPages((prev) =>
                          prev.map((p) =>
                            p.id === page.id
                              ? { ...p, crop: Number(e.target.value) }
                              : p,
                          ),
                        )
                      }
                    />
                    <output>{page.crop}%</output>
                  </label>
                  <button
                    type="button"
                    disabled={busy || page.crop === 0}
                    onClick={() => void edit(page, "crop")}
                  >
                    <Scissors size={18} />
                    {t("crop")}
                  </button>
                </details>
              )}
            </article>
          ))}
        </div>
      )}
      {pages.length > 0 && (
        <>
          {cloudAvailable && (
            <label className="check-label">
              <input
                type="checkbox"
                checked={consent}
                disabled={busy}
                onChange={(e) => setConsent(e.target.checked)}
              />
              {t("cloudConsent")}
            </label>
          )}
          <button
            className="primary"
            type="button"
            disabled={busy}
            onClick={() => void read()}
          >
            {t(busy ? "reading" : "readPages")}
          </button>
        </>
      )}
      <div role="status" aria-live="polite">
        {busy && <p>{t("reading")}</p>}
      </div>
      {error && (
        <p role="alert" className="notice warning">
          {t(error)}
        </p>
      )}
      {result && (
        <div className="readings">
          <h3>{t("readings")}</h3>
          <p>{t("chooseOne")}</p>
          {result.warnings.map((key) => (
            <p className="notice" key={key}>
              {t(key)}
            </p>
          ))}
          {result.medicines.map((medicine, i) => (
            <article className="reading" key={i}>
              <span className="eyebrow">{t("page", { n: medicine.page })}</span>
              <h4 dir="auto">{medicine.name.value}</h4>
              <p>
                {t(
                  medicine.name.confidence < 0.65
                    ? "uncertain"
                    : "review_readings",
                )}
              </p>
              <p>
                {t("confidence", {
                  n: Math.round(medicine.name.confidence * 100),
                })}
              </p>
              <dl>
                {(
                  ["strength", "dose", "frequency", "duration", "food"] as const
                )
                  .filter((k) => medicine[k])
                  .map((k) => (
                    <div key={k}>
                      <dt>{t(k)}</dt>
                      <dd dir="auto">
                        {medicine[k]!.value}{" "}
                        <small>
                          ({Math.round(medicine[k]!.confidence * 100)}%)
                        </small>
                      </dd>
                    </div>
                  ))}
              </dl>
              <details>
                <summary>{t("details")}</summary>
                <p dir="auto">{medicine.original_line}</p>
              </details>
              <button type="button" onClick={() => onName(medicine.name.value)}>
                {t("chooseReading")}
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
