import { useEffect, useRef, useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ClipboardList,
  Heart,
  LockKeyhole,
  Pill,
  ShieldCheck,
  AlertTriangle,
  HelpCircle,
} from "lucide-react";
import { api } from "./api";
import type { Patient, Report, Evidence } from "./types";
import MedicinePicker, {
  blankPicker,
  type PickerState,
} from "./MedicinePicker";
import Speech from "./Speech";
import { languages } from "./i18n";
import Catalogue, { SourceList, ProductPage } from "./Catalogue";

type Answer = "yes" | "no" | "unknown";
type HealthState = Patient & {
  conditions_answer: Answer;
  allergies_answer: Answer;
  current_medicines_answer: Answer;
};
const emptyHealth = (): HealthState => ({
  age: null,
  conditions: [],
  allergies: [],
  current_medicines: [],
  pregnancy: "unknown",
  breastfeeding: "unknown",
  conditions_answer: "unknown",
  allergies_answer: "unknown",
  current_medicines_answer: "unknown",
});

function Answers({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: Answer) => void;
}) {
  const { t } = useTranslation();
  return (
    <fieldset className="question">
      <legend>{label}</legend>
      <div className="answer-options">
        {(["yes", "no", "unknown"] as const).map((answer) => (
          <label className={value === answer ? "chosen" : ""} key={answer}>
            <input
              name={id}
              type="radio"
              value={answer}
              checked={value === answer}
              onChange={() => onChange(answer)}
            />
            {t(answer === "unknown" ? "notSure" : answer)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function HealthQuestions({
  value,
  onChange,
  cloudAvailable,
  currentPicker,
  onCurrentPicker,
}: {
  value: HealthState;
  onChange: (value: HealthState) => void;
  cloudAvailable: boolean;
  currentPicker: PickerState;
  onCurrentPicker: (p: PickerState) => void;
}) {
  const { t } = useTranslation();
  const update = (part: Partial<HealthState>) =>
    onChange({ ...value, ...part });
  return (
    <div className="health-questions">
      <p className="intro-small">{t("optionalHelp")}</p>
      <Answers
        id="conditions"
        label={t("conditions")}
        value={value.conditions_answer}
        onChange={(answer) =>
          update({
            conditions_answer: answer,
            conditions: answer === "yes" ? value.conditions : [],
          })
        }
      />
      {value.conditions_answer === "yes" && (
        <div className="condition-options">
          {[
            ["diabetes", "diabetes"],
            ["bloodPressure", "hypertension"],
            ["heart", "heart disease"],
            ["kidney", "kidney disease"],
            ["liver", "liver disease"],
            ["asthma", "asthma"],
            ["other", "other"],
          ].map(([label, condition]) => (
            <label className="check-label" key={condition}>
              <input
                type="checkbox"
                checked={value.conditions.includes(condition)}
                onChange={(e) =>
                  update({
                    conditions: e.target.checked
                      ? [...value.conditions, condition]
                      : value.conditions.filter(
                          (c) =>
                            c !== condition &&
                            !(condition === "other" && c.startsWith("other: ")),
                        ),
                  })
                }
              />
              {t(label)}
            </label>
          ))}
        </div>
      )}
      {value.conditions.includes("other") && (
        <label>
          {t("other")}
          <input
            maxLength={120}
            value={
              value.conditions.find((c) => c.startsWith("other: "))?.slice(7) ||
              ""
            }
            onChange={(e) =>
              update({
                conditions: [
                  ...value.conditions.filter((c) => !c.startsWith("other: ")),
                  ...(e.target.value ? ["other: " + e.target.value] : []),
                ],
              })
            }
          />
        </label>
      )}
      <Answers
        id="current"
        label={t("current")}
        value={value.current_medicines_answer}
        onChange={(answer) =>
          update({
            current_medicines_answer: answer,
            current_medicines: answer === "yes" ? value.current_medicines : [],
          })
        }
      />
      {value.current_medicines_answer === "yes" && (
        <section className="nested-card">
          <ul>
            {value.current_medicines.map((medicine, i) => (
              <li key={i}>
                <span dir="auto">{medicine}</span>
                <button
                  type="button"
                  onClick={() =>
                    update({
                      current_medicines: value.current_medicines.filter(
                        (_, index) => index !== i,
                      ),
                    })
                  }
                >
                  {t("remove")}
                </button>
              </li>
            ))}
          </ul>
          <MedicinePicker
            id="current"
            value={currentPicker}
            onChange={onCurrentPicker}
            cloudAvailable={cloudAvailable}
          />
          <button
            type="button"
            disabled={
              !currentPicker.medicine.confirmed ||
              value.current_medicines.length >= 30
            }
            onClick={() => {
              update({
                current_medicines: [
                  ...value.current_medicines,
                  currentPicker.medicine.name,
                ],
              });
              onCurrentPicker({
                ...blankPicker(),
                document: currentPicker.document,
              });
            }}
          >
            {t("addMedicine")}
          </button>
        </section>
      )}
      <Answers
        id="allergies"
        label={t("allergies")}
        value={value.allergies_answer}
        onChange={(answer) =>
          update({
            allergies_answer: answer,
            allergies: answer === "yes" ? value.allergies : [],
          })
        }
      />
      {value.allergies_answer === "yes" && (
        <label>
          {t("allergyNames")}
          <input
            maxLength={160}
            value={value.allergies.join(", ")}
            onChange={(e) =>
              update({
                allergies: e.target.value
                  ? e.target.value
                      .split(",")
                      .map((s) => s.trim())
                      .filter(Boolean)
                  : [],
              })
            }
          />
        </label>
      )}
      <label className="age-field">
        {t("age")}
        <input
          type="number"
          min="0"
          max="120"
          step="1"
          value={value.age ?? ""}
          onChange={(e) =>
            update({
              age: e.target.value === "" ? null : Number(e.target.value),
            })
          }
        />
      </label>
      <details>
        <summary>{t("pregnancySection")}</summary>
        <Answers
          id="pregnancy"
          label={t("pregnancy")}
          value={value.pregnancy}
          onChange={(pregnancy) => update({ pregnancy })}
        />
        <Answers
          id="breastfeeding"
          label={t("breastfeeding")}
          value={value.breastfeeding}
          onChange={(breastfeeding) => update({ breastfeeding })}
        />
      </details>
    </div>
  );
}

function Source({ source }: { source: Evidence }) {
  const { t } = useTranslation();
  return (
    <article className="source">
      <a href={source.url || undefined} target="_blank" rel="noreferrer">
        {source.name}
      </a>
      <p>
        {t("retrieved")}: {source.retrieved_at}{" "}
        {source.updated_at && ` · ${t("updated")}: ${source.updated_at}`}
      </p>
      {source.synthetic && <p>{t("sample")}</p>}
      {source.stale && <p>{t("stale")}</p>}
      <p lang="en">{source.scope}</p>
    </article>
  );
}

const dimensions: Record<string, string> = {
  "Active ingredients": "ingredient",
  "Ingredient count": "ingredient",
  "Salt forms": "salt",
  Strength: "strength",
  "Dosage form": "form",
  Route: "route",
  "Release mechanism": "release",
  "Product identity & equivalence evidence": "identity",
};
function PatientResults({ report }: { report: Report | null }) {
  const { t, i18n } = useTranslation();
  if (!report)
    return (
      <main className="container">
        <h1>{t("noReport")}</h1>
        <Link className="button primary" to="/compare">
          {t("check")}
        </Link>
      </main>
    );
  const status =
    report.status === "VERIFIED_CRITERIA_MATCH"
      ? "matching"
      : report.status === "IMPORTANT_DIFFERENCE_FOUND"
        ? "difference"
        : "unable";
  const Icon =
    status === "matching"
      ? ShieldCheck
      : status === "difference"
        ? AlertTriangle
        : HelpCircle;
  const urgent = report.safety.findings.some(
    (f) => f.message_key === "ibu-urgent",
  );
  const speech = `${t(status)}. ${t(status + "Why")} ${t("caution")} ${t("incomplete")} ${urgent ? t("urgent") : ""}`;
  return (
    <main className="container report">
      <div className="section-top no-print">
        <Link to="/compare">
          <ArrowLeft />
          {t("back")}
        </Link>
        <button type="button" onClick={() => window.print()}>
          {t("print")}
        </button>
      </div>
      <span className="eyebrow">{t("results")}</span>
      <section className={`result-hero ${status}`}>
        <Icon size={44} />
        <h1>{t(status)}</h1>
        <p className="intro-small">{t(status + "Why")}</p>
      </section>
      <p className="notice warning">{t("caution")}</p>
      {report.demo && <p className="notice">{t("demo")}</p>}
      <Speech text={speech} />
      <div className="medicine-pair">
        <article>
          <span>{t("original")}</span>
          <h2 dir="auto">{report.prescribed.name}</h2>
        </article>
        <article>
          <span>{t("alternative")}</span>
          <h2 dir="auto">{report.alternative.name}</h2>
        </article>
      </div>
      <section className="card">
        <h2>{t("know")}</h2>
        <p>{t("incomplete")}</p>
        {report.safety.unassessed_medicines?.map((name) => (
          <p className="notice" key={name}>
            {t("unassessed", { name })}
          </p>
        ))}
        {report.safety.findings.map((finding, index) => (
          <article
            className={`notice ${finding.message_key === "ibu-urgent" ? "warning" : ""}`}
            key={index}
          >
            <strong dir="auto">{finding.affected}</strong>
            <p>
              {t(
                finding.message_key === "ibu-urgent"
                  ? "urgent"
                  : finding.message_key && i18n.exists(finding.message_key)
                    ? finding.message_key
                    : "safetyReview",
              )}
            </p>
            <details>
              <summary>{t("originalEvidence")}</summary>
              <div lang="en">
                <p>{finding.explanation}</p>
                <p>{finding.next_step}</p>
                <p>{finding.uncertainty}</p>
              </div>
              {finding.evidence.map((source) => (
                <Source key={source.id} source={source} />
              ))}
            </details>
          </article>
        ))}
      </section>
      <section className="card">
        <h2>{t("details")}</h2>
        <div className="check-list">
          {report.checks.map((check, index) => (
            <article key={index} className={`check-row ${check.status}`}>
              <span>{t(dimensions[check.dimension] || "identity")}</span>
              <strong>
                {t(
                  check.status === "match"
                    ? "match"
                    : check.status === "difference"
                      ? "different"
                      : "missing",
                )}
              </strong>
              <details>
                <summary>{t("evidence")}</summary>
                <p>
                  {t("original")}: <span lang="en">{check.prescribed}</span>
                </p>
                <p>
                  {t("alternative")}: <span lang="en">{check.alternative}</span>
                </p>
                <p lang="en">{check.explanation}</p>
                {check.evidence.map((source) => (
                  <Source key={source.id} source={source} />
                ))}
              </details>
            </article>
          ))}
        </div>
      </section>
      <details className="card">
        <summary>{t("evidence")}</summary>
        <p>
          {report.id} · {new Date(report.created_at).toLocaleString()}
        </p>
        {report.sources.map((source) => (
          <Source key={source.id} source={source} />
        ))}
        <details>
          <summary>{t("originalEvidence")}</summary>
          <div lang="en">
            {[...report.limitations, ...report.safety.unresolved].map(
              (line, i) => (
                <p key={i}>{line}</p>
              ),
            )}
          </div>
        </details>
      </details>
    </main>
  );
}

export default function PatientApp() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate(),
    location = useLocation();
  const [original, setOriginal] = useState(blankPicker),
    [alternative, setAlternative] = useState(blankPicker),
    [current, setCurrent] = useState(blankPicker);
  const [health, setHealth] = useState(emptyHealth),
    [report, setReport] = useState<Report | null>(null);
  const [step, setStep] = useState(0),
    [guided, setGuided] = useState(false),
    [replacement, setReplacement] = useState<Answer>("unknown");
  const [size, setSize] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(false);
  const requestVersion = useRef(0),
    heading = useRef<HTMLHeadingElement>(null);
  const config = useQuery({
    queryKey: ["public-config-v2"],
    queryFn: () =>
      api<{ demo_mode: boolean; cloud_ocr_available: boolean }>(
        "/api/v1/config",
      ),
  });
  useEffect(() => {
    heading.current?.focus();
  }, [step, location.pathname]);
  const cloud = config.data?.cloud_ocr_available ?? false;
  const stepLabels = ["original", "alternative", "health"];
  function changed(action: () => void) {
    requestVersion.current++;
    setBusy(false);
    setError(false);
    setReport(null);
    action();
  }
  function start(prescription: boolean) {
    setStep(0);
    navigate("/compare" + (prescription ? "?prescription=1" : ""));
  }
  async function compare(skip = false) {
    const version = ++requestVersion.current;
    setBusy(true);
    setError(false);
    try {
      const result = await api<Report>("/api/v1/comparisons", {
        method: "POST",
        body: JSON.stringify({
          prescribed: original.medicine,
          alternative: alternative.medicine,
          patient: skip ? emptyHealth() : health,
        }),
      });
      if (version === requestVersion.current) {
        setReport(result);
        navigate("/results");
      }
    } catch {
      if (version === requestVersion.current) setError(true);
    } finally {
      if (version === requestVersion.current) setBusy(false);
    }
  }
  const ready = (step === 0 ? original : alternative).medicine.confirmed;
  return (
    <div className={`patient-app text-size-${size}`}>
      <a className="skip-link" href="#main">
        {t("skip")}
      </a>
      <header className="site-header">
        <div className="header-main">
          <Link className="brand" to="/">
            <span>
              <ShieldCheck size={28} />
            </span>
            MediVerify
          </Link>
          <div className="preferences">
            <label>
              {t("language")}
              <select
                aria-label={t("language")}
                value={i18n.language}
                onChange={(e) => void i18n.changeLanguage(e.target.value)}
              >
                {Object.entries(languages).map(([code, label]) => (
                  <option value={code} key={code}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset className="size-controls">
              <legend>{t("textSize")}</legend>
              {[0, 1, 2].map((n) => (
                <button
                  type="button"
                  key={n}
                  aria-pressed={size === n}
                  aria-label={`${t("textSize")} ${18 + n * 4}`}
                  onClick={() => setSize(n)}
                >
                  {n === 0 ? "A" : n === 1 ? "A+" : "A++"}
                </button>
              ))}
            </fieldset>
          </div>
        </div>
        <nav aria-label={t("home")}>
          <NavLink to="/" end>
            {t("home")}
          </NavLink>
          <NavLink to="/compare">{t("check")}</NavLink>
          <NavLink to="/how-it-works">{t("about")}</NavLink>
        </nav>
      </header>
      {(config.data?.demo_mode ?? true) && (
        <div className="demo-banner">{t("demo")}</div>
      )}
      {i18n.language !== "en" && (
        <div className="translation-banner">{t("translationNotice")}</div>
      )}
      <div id="main" tabIndex={-1}>
        <Routes>
          <Route
            path="/"
            element={
              <main className="container landing">
                <span className="eyebrow">
                  <Heart size={18} />
                  MediVerify
                </span>
                <h1>{t("welcome")}</h1>
                <p className="intro">{t("intro")}</p>
                <div className="start-choices">
                  <button className="choice-card" onClick={() => start(false)}>
                    <span className="choice-icon">
                      <Pill size={34} />
                    </span>
                    <h2>{t("medicineChoice")}</h2>
                    <p>{t("medicineHint")}</p>
                    <ArrowRight />
                  </button>
                  <button
                    className="choice-card prescription"
                    onClick={() => start(true)}
                  >
                    <span className="choice-icon">
                      <ClipboardList size={34} />
                    </span>
                    <h2>{t("prescriptionChoice")}</h2>
                    <p>{t("prescriptionHint")}</p>
                    <ArrowRight />
                  </button>
                </div>
                <label className="check-label guided-choice">
                  <input
                    type="checkbox"
                    checked={guided}
                    onChange={(e) => setGuided(e.target.checked)}
                  />
                  {t("guided")}
                </label>
                <div className="trust-row">
                  <LockKeyhole />
                  <p>{t("privacy")}</p>
                </div>
                <p className="notice">{t("caution")}</p>
              </main>
            }
          />
          <Route
            path="/compare"
            element={
              <main className="container workspace">
                <div
                  className="stepper"
                  aria-label={t("step", { n: step + 1 })}
                >
                  {stepLabels.map((label, i) => (
                    <div
                      key={label}
                      className={
                        i === step ? "active" : i < step ? "complete" : ""
                      }
                      aria-current={i === step ? "step" : undefined}
                    >
                      <span>{i < step ? <Check size={18} /> : i + 1}</span>
                      <b>{t(label)}</b>
                    </div>
                  ))}
                </div>
                <span className="eyebrow">{t("step", { n: step + 1 })}</span>
                <h1 ref={heading} tabIndex={-1}>
                  {t(stepLabels[step])}
                </h1>
                {guided && (
                  <Speech
                    text={`${t(stepLabels[step])}. ${t(step === 2 ? "optionalHelp" : "nameHelp")}`}
                  />
                )}
                <section className="card flow-card">
                  {step === 0 && (
                    <>
                      {location.search.includes("prescription=1") && (
                        <div className="notice">
                          <h2>{t("prescriptionChoice")}</h2>
                          <p>{t("prescriptionHint")}</p>
                          <p>{t("printed_only")}</p>
                        </div>
                      )}
                      <MedicinePicker
                        id="original"
                        preferDocuments={location.search.includes(
                          "prescription=1",
                        )}
                        value={original}
                        onChange={(p) => changed(() => setOriginal(p))}
                        cloudAvailable={cloud}
                      />
                    </>
                  )}
                  {step === 1 && (
                    <>
                      <Answers
                        id="replacement"
                        label={t("replacementQuestion")}
                        value={replacement}
                        onChange={(answer) =>
                          changed(() => setReplacement(answer))
                        }
                      />
                      {replacement === "yes" ? (
                        <MedicinePicker
                          id="alternative"
                          value={alternative}
                          onChange={(p) => changed(() => setAlternative(p))}
                          cloudAvailable={cloud}
                        />
                      ) : (
                        <p className="notice">{t("noReplacement")}</p>
                      )}
                    </>
                  )}
                  {step === 2 && (
                    <HealthQuestions
                      value={health}
                      onChange={(p) => changed(() => setHealth(p))}
                      cloudAvailable={cloud}
                      currentPicker={current}
                      onCurrentPicker={(p) => changed(() => setCurrent(p))}
                    />
                  )}
                </section>
                {error && (
                  <p className="notice warning" role="alert">
                    {t("error")}
                  </p>
                )}
                <div role="status">{busy && <p>{t("comparing")}</p>}</div>
                <div className="flow-actions">
                  <button
                    disabled={busy}
                    onClick={() => (step ? setStep(step - 1) : navigate("/"))}
                  >
                    <ArrowLeft />
                    {t("back")}
                  </button>
                  {step < 2 ? (
                    <button
                      className="primary"
                      disabled={!ready || (step === 1 && replacement !== "yes")}
                      onClick={() => setStep(step + 1)}
                    >
                      {t("next")}
                      <ArrowRight />
                    </button>
                  ) : (
                    <div className="button-row">
                      <button
                        disabled={busy}
                        onClick={() => void compare(true)}
                      >
                        {t("skip")}
                      </button>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => void compare()}
                      >
                        {t("compare")}
                        <ArrowRight />
                      </button>
                    </div>
                  )}
                </div>
              </main>
            }
          />
          <Route path="/results" element={<PatientResults report={report} />} />
          <Route path="/history" element={<PatientResults report={report} />} />
          <Route path="/medicines" element={<Catalogue />} />
          <Route path="/medicines/:id" element={<ProductPage />} />
          <Route path="/sources" element={<SourceList />} />
          <Route
            path="*"
            element={
              <main className="container">
                <h1>{t("about")}</h1>
                <div className="card">
                  <p>{t("aboutText")}</p>
                  <p>{t("privacy")}</p>
                  <p className="notice warning">{t("caution")}</p>
                  <p>{t("translationNotice")}</p>
                </div>
                <Link className="button primary" to="/compare">
                  {t("check")}
                </Link>
              </main>
            }
          />
        </Routes>
      </div>
      <footer className="site-footer">
        <span className="brand">
          <ShieldCheck />
          MediVerify
        </span>
        <p>{t("privacy")}</p>
        <button
          type="button"
          onClick={() => {
            window.speechSynthesis?.cancel();
            window.location.assign("/");
          }}
        >
          {t("clear")}
        </button>
        <Link to="/privacy">{t("about")}</Link>
        <Link to="/medicines">{t("library")}</Link>
        <Link to="/sources">{t("sources")}</Link>
      </footer>
    </div>
  );
}
