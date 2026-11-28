import { Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  HelpCircle,
  Printer,
  ShieldCheck,
} from "lucide-react";
import type { Evidence, Report } from "./types";
export function EvidenceLink({ source }: { source: Evidence }) {
  return (
    <div className="evidence">
      <strong>
        {source.url ? (
          <a href={source.url} target="_blank" rel="noreferrer">
            {source.name} ↗
          </a>
        ) : (
          source.name
        )}
      </strong>
      <small>
        Retrieved {source.retrieved_at}
        {source.updated_at && ` · Source updated ${source.updated_at}`}
        {source.synthetic
          ? " · SYNTHETIC"
          : source.stale
            ? " · REVIEW OVERDUE"
            : ""}
      </small>
      <p>{source.scope}</p>
    </div>
  );
}
const labels: Record<string, string> = {
  IMPORTANT_DIFFERENCE_FOUND: "An important difference was found",
  UNABLE_TO_VERIFY: "Interchangeability could not be verified",
  VERIFIED_CRITERIA_MATCH: "Documented comparison criteria match",
};
export default function Results({ report }: { report: Report | null }) {
  if (!report)
    return (
      <main className="container narrow empty-state">
        <HelpCircle size={40} />
        <h1>No report in this session.</h1>
        <p>
          For your privacy, reports are not stored. Start a comparison to review
          your medicines.
        </p>
        <Link className="button primary" to="/compare">
          Compare medicines <ArrowRight size={17} />
        </Link>
      </main>
    );
  const differences = report.checks.filter(
    (c) => c.status === "difference",
  ).length;
  const matches = report.checks.filter((c) => c.status === "match").length;
  const unknowns = report.checks.filter((c) => c.status === "unknown").length;
  return (
    <main className="container results">
      <div className="results-nav">
        <Link to="/compare">
          <ArrowLeft size={16} /> Edit medicine details
        </Link>
        <button
          type="button"
          className="button secondary small"
          onClick={() => window.print()}
        >
          <Printer size={16} /> Print report
        </button>
      </div>
      <div className="eyebrow teal">YOUR COMPARISON REPORT</div>
      <h1>Here’s what the details tell us.</h1>
      <p className="muted">
        Created {new Date(report.created_at).toLocaleString()} ·{" "}
        {report.demo
          ? "Synthetic demonstration"
          : "User-confirmed details; identities unverified"}
      </p>
      <section
        className={`verdict ${report.status === "IMPORTANT_DIFFERENCE_FOUND" ? "difference" : ""}`}
      >
        <AlertTriangle size={28} />
        <div>
          <span className="eyebrow">
            {report.demo ? "DEMONSTRATION RESULT" : "PRODUCT COMPARISON"}
          </span>
          <h2>{labels[report.status]}</h2>
          <p>{report.summary}</p>
        </div>
      </section>
      {report.demo && (
        <div className="notice">
          These are invented demonstration products. This report cannot support
          a real-world treatment decision.
        </div>
      )}
      <div className="result-stats">
        <div>
          <Check size={21} />
          <strong>{matches}</strong>
          <span>Entered criteria match</span>
        </div>
        <div>
          <AlertTriangle size={21} />
          <strong>{differences}</strong>
          <span>Important differences</span>
        </div>
        <div>
          <HelpCircle size={21} />
          <strong>{unknowns}</strong>
          <span>Unresolved criteria</span>
        </div>
      </div>
      <section className="card comparison-table">
        <div className="section-heading">
          <div>
            <span className="eyebrow">SIDE BY SIDE</span>
            <h2>Compare the details</h2>
          </div>
          <span className="badge subtle">NOT A SAFETY CLEARANCE</span>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Comparison criteria</th>
                <th scope="col">
                  <small>PRESCRIBED</small>
                  {report.prescribed.name}
                </th>
                <th scope="col">
                  <small>ALTERNATIVE</small>
                  {report.alternative.name}
                </th>
                <th scope="col">Finding</th>
              </tr>
            </thead>
            <tbody>
              {report.checks.map((c) => (
                <tr key={c.dimension}>
                  <th scope="row">
                    {c.dimension}
                    <details>
                      <summary>How this was checked</summary>
                      <p>{c.explanation}</p>
                      {c.evidence.map((s) => (
                        <EvidenceLink key={s.id} source={s} />
                      ))}
                    </details>
                  </th>
                  <td>{c.prescribed}</td>
                  <td>{c.alternative}</td>
                  <td>
                    <span className={`status ${c.status}`}>
                      {c.status === "match" ? (
                        <Check size={14} />
                      ) : c.status === "difference" ? (
                        <AlertTriangle size={14} />
                      ) : (
                        <HelpCircle size={14} />
                      )}{" "}
                      {c.status === "match"
                        ? "Match"
                        : c.status === "difference"
                          ? "Different"
                          : "Unverified"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      <div className="results-columns">
        <section className="card safety-card">
          <span className="eyebrow">A SEPARATE CHECK</span>
          <h2>Patient-specific safety</h2>
          <div className="notice">
            Incomplete assessment. A matching product can still be unsuitable
            for an individual.
          </div>
          {report.safety.findings.length ? (
            report.safety.findings.map((f, i) => (
              <article className="finding" key={i}>
                <div>
                  <span className="badge">
                    {f.category.replaceAll("_", " ")}
                  </span>
                  <span className="muted">
                    {f.severity.replaceAll("_", " ")}
                  </span>
                </div>
                <h3>{f.affected}</h3>
                <p>{f.explanation}</p>
                <p className="next-step">{f.next_step}</p>
                <details>
                  <summary>Evidence & uncertainty</summary>
                  <p>{f.uncertainty}</p>
                  {f.evidence.length ? (
                    f.evidence.map((s) => (
                      <EvidenceLink key={s.id} source={s} />
                    ))
                  ) : (
                    <p>
                      Based on an exact match between your submitted entries; no
                      independent clinical claim.
                    </p>
                  )}
                </details>
              </article>
            ))
          ) : (
            <p className="empty-note">
              No supported clinical findings were generated. This does not mean
              the medicines are safe.
            </p>
          )}
        </section>
        <aside className="card unresolved">
          <span className="eyebrow">WHAT WE STILL DON’T KNOW</span>
          <h2>Unresolved checks</h2>
          <ul>
            {report.safety.unresolved.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
          <div className="next-box">
            <ShieldCheck size={25} />
            <h3>Bring both packs to your pharmacist.</h3>
            <p>
              Confirm the exact product, salt, strength, formulation and whether
              the proposed replacement is appropriate for your prescription.
            </p>
          </div>
        </aside>
      </div>
      <section className="card evidence-card">
        <h2>Sources & limitations</h2>
        {report.sources.map((s) => (
          <EvidenceLink key={s.id} source={s} />
        ))}
        <ul>
          {report.limitations.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <small>
          Report reference: {report.id}. This is not a saved-report link.
        </small>
      </section>
    </main>
  );
}
