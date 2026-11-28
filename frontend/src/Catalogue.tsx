import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { Product, Evidence } from "./types";
import { api } from "./api";

export function SourceList() {
  const { t } = useTranslation();
  const { data, isError } = useQuery({
    queryKey: ["sources"],
    queryFn: () => api<Evidence[]>("/api/v1/sources"),
  });
  return (
    <main className="container">
      <h1>{t("sources")}</h1>
      {isError && <p role="alert">{t("error")}</p>}
      {data?.map((source) => (
        <article className="card" key={source.id}>
          <h2>
            <a href={source.url || undefined} target="_blank" rel="noreferrer">
              {source.name}
            </a>
          </h2>
          <p>
            {t("retrieved")}: {source.retrieved_at}
          </p>
          {source.updated_at && (
            <p>
              {t("updated")}: {source.updated_at}
            </p>
          )}
          {source.synthetic && <p>{t("sample")}</p>}
          {source.stale && <p>{t("stale")}</p>}
          <details>
            <summary>{t("originalEvidence")}</summary>
            <p lang="en">{source.scope}</p>
          </details>
        </article>
      ))}
    </main>
  );
}
export default function Catalogue() {
  const { t } = useTranslation();
  const [query, setQuery] = useState(""),
    [term, setTerm] = useState(""),
    [page, setPage] = useState(1);
  const { data, isError, isFetching } = useQuery({
    queryKey: ["catalogue", term, page],
    queryFn: () =>
      api<{ items: Product[]; total: number }>(
        `/api/v1/medicines/search?q=${encodeURIComponent(term)}&page=${page}&page_size=10`,
      ),
  });
  return (
    <main className="container">
      <h1>{t("library")}</h1>
      <form
        className="search-row"
        onSubmit={(e) => {
          e.preventDefault();
          setTerm(query);
          setPage(1);
        }}
      >
        <label>
          {t("name")}
          <input
            value={query}
            maxLength={120}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <button type="submit">{t("search")}</button>
      </form>
      {isError && <p role="alert">{t("error")}</p>}
      {isFetching && <p role="status">{t("searching")}</p>}
      {data?.total === 0 && <p>{t("noMatch")}</p>}
      {data?.items.map((product) => (
        <article className="card" key={product.product_id}>
          <h2>
            <Link to={`/medicines/${product.product_id}`}>{product.name}</Link>
          </h2>
          <p dir="auto">
            {product.ingredients
              .map((c) => `${c.name} ${c.strength ?? "?"} ${c.unit ?? ""}`)
              .join(" + ")}
          </p>
          {product.synthetic && <p>{t("sample")}</p>}
          <p>
            {t("manufacturer")}: {product.manufacturer || t("unknown")}
          </p>
        </article>
      ))}
      <div className="button-row">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
          {t("back")}
        </button>
        <button
          disabled={!data || page * 10 >= data.total}
          onClick={() => setPage(page + 1)}
        >
          {t("next")}
        </button>
      </div>
    </main>
  );
}
export function ProductPage() {
  const { id } = useParams(),
    { t } = useTranslation();
  const { data, isError } = useQuery({
    queryKey: ["product", id],
    queryFn: () =>
      api<Product>(`/api/v1/medicines/${encodeURIComponent(id || "")}`),
  });
  return (
    <main className="container">
      <Link to="/medicines">{t("back")}</Link>
      {isError && <p role="alert">{t("error")}</p>}
      {data && (
        <>
          <h1>{data.name}</h1>
          <div className="card">
            {data.synthetic && <p className="notice">{t("sample")}</p>}
            <p>
              {t("manufacturer")}: {data.manufacturer || t("unknown")}
            </p>
            {data.ingredients.map((c, i) => (
              <p key={i} dir="auto">
                {c.name} · {c.salt ?? t("unknown")} · {c.strength ?? "?"}{" "}
                {c.unit ?? ""} / {c.per}{" "}
                {c.basis === "unit" ? t("unit") : c.basis}
              </p>
            ))}
            <p>
              {t("form")}: {t(data.form || "unknown")}
            </p>
            <p>
              {t("route")}: {t(data.route || "unknown")}
            </p>
            <p>
              {t("release")}: {t(data.release || "unknown")}
            </p>
            <p>
              {t("retrieved")}: {data.evidence.retrieved_at}
            </p>
            <a href={data.evidence.url || undefined}>{data.evidence.name}</a>
            <p className="notice">{t("caution")}</p>
          </div>
        </>
      )}
    </main>
  );
}
