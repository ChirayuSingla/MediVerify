import { useEffect, useState } from "react";
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ClipboardList,
  FileCheck2,
  HeartHandshake,
  LockKeyhole,
  Menu,
  Pill,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import Workspace from "./Workspace";
import Results, { EvidenceLink } from "./Results";
import { api } from "./api";
import type { Evidence, Product, Report } from "./types";

function Landing({ name }: { name: string }) {
  return (
    <main>
      <section className="hero container">
        <div className="hero-copy">
          <div className="eyebrow teal">
            <span className="tiny-line" /> MEDICINE CLARITY, MADE SIMPLE
          </div>
          <h1>
            Different brand.
            <br />
            Same medicine?
            <br />
            <em>Let’s check the details.</em>
          </h1>
          <p>
            A replacement at the pharmacy can leave you with questions. Compare
            the ingredients, strength and formulation—and know what to ask
            before you switch.
          </p>
          <div className="hero-actions">
            <Link className="button primary" to="/compare">
              Compare medicines <ArrowRight size={18} />
            </Link>
            <Link className="understated-link" to="/how-it-works">
              How it works <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="hero-trust">
            <span>
              <Check size={15} /> No account needed
            </span>
            <span>
              <LockKeyhole size={14} /> No saved health profile
            </span>
          </div>
        </div>
        <div
          className="hero-visual"
          aria-label="Illustration of two medicine labels being compared"
        >
          <div className="visual-caption">
            <span className="live-dot" /> A CLOSER LOOK AT THE LABEL
          </div>
          <div className="medicine-box box-a">
            <div className="pack-brand">
              <Pill size={22} /> DEMO PRODUCT A
            </div>
            <div className="pack-main">
              <span>Ingredient X</span>
              <strong>
                500 <small>mg</small>
              </strong>
              <span>Oral tablets</span>
            </div>
            <div className="pack-band">
              IMMEDIATE RELEASE <span>10 tablets</span>
            </div>
          </div>
          <div className="medicine-box box-b">
            <div className="pack-brand">
              <Pill size={22} /> DEMO PRODUCT B
            </div>
            <div className="pack-main">
              <span>Ingredient X</span>
              <strong>
                500 <small>mg</small>
              </strong>
              <span>Oral tablets</span>
            </div>
            <div className="pack-band">
              IMMEDIATE RELEASE <span>10 tablets</span>
            </div>
          </div>
          <div className="visual-card">
            <div className="number-icon">
              <FileCheck2 size={21} />
            </div>
            <div>
              <strong>Look beyond the brand name.</strong>
              <span>Ingredients. Strength. Formulation. Evidence.</span>
            </div>
          </div>
          <span className="illustration-note">
            Illustration only · matching labels do not prove interchangeability
          </span>
        </div>
      </section>
      <section className="reassurance">
        <div className="container reassurance-grid">
          <div>
            <FileCheck2 />
            <span>
              <strong>Compare the essentials</strong>
              <small>Every ingredient, strength and formulation</small>
            </span>
          </div>
          <div>
            <HeartHandshake />
            <span>
              <strong>Consider your health context</strong>
              <small>Separate, limited patient-specific checks</small>
            </span>
          </div>
          <div>
            <ShieldCheck />
            <span>
              <strong>See the evidence and its limits</strong>
              <small>Unknown information stays unknown</small>
            </span>
          </div>
        </div>
      </section>
      <section className="container how-section">
        <div className="section-title">
          <div>
            <span className="eyebrow teal">
              FROM CONFUSION TO A CLEARER CONVERSATION
            </span>
            <h2>Three steps. Better questions.</h2>
          </div>
          <Link to="/how-it-works" className="understated-link">
            Understand the process <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="how-grid">
          {[
            [
              "01",
              "Add both medicines",
              "Search the catalogue, enter the label details, or upload a clear packaging photo.",
              Pill,
            ],
            [
              "02",
              "Review what’s on the label",
              "Confirm each ingredient and formulation. Add relevant health information if you choose.",
              ClipboardList,
            ],
            [
              "03",
              "Bring the findings to a professional",
              "See differences and unanswered questions, then review the replacement with your pharmacist.",
              HeartHandshake,
            ],
          ].map(([number, title, text, Icon]) => {
            const I = Icon as typeof Pill;
            return (
              <article key={String(number)}>
                <div>
                  <span>{String(number)}</span>
                  <I size={24} />
                </div>
                <h3>{String(title)}</h3>
                <p>{String(text)}</p>
              </article>
            );
          })}
        </div>
      </section>
      <section className="container">
        <div className="boundary-card">
          <ShieldCheck size={30} />
          <div>
            <h2>A useful check. A professional decision.</h2>
            <p>
              {name} provides medicine information, not a diagnosis or
              permission to substitute. Never start, stop or change a
              prescription solely on an automated report. Indian medicine
              coverage and clinical checks are limited.
            </p>
          </div>
          <Link to="/sources" className="understated-link">
            Our sources & limits <ArrowUpRight size={17} />
          </Link>
        </div>
      </section>
    </main>
  );
}

function InfoPage({ kind }: { kind: string }) {
  const sources = useQuery({
    queryKey: ["sources"],
    queryFn: () => api<Evidence[]>("/api/v1/sources"),
    enabled: kind === "sources",
  });
  const pages: Record<
    string,
    {
      label: string;
      title: string;
      intro: string;
      sections: [string, string][];
    }
  > = {
    "how-it-works": {
      label: "OUR APPROACH",
      title: "Details first. Evidence always.",
      intro:
        "Product comparison and personal safety are different questions. MediVerify keeps them separate.",
      sections: [
        [
          "1. Identify and confirm",
          "Search or enter both products. OCR reads visible text but can make mistakes, especially with handwriting. Suggestions are never automatically confirmed. Verify every ingredient, salt, strength, dosage form, route and release mechanism.",
        ],
        [
          "2. Compare independently",
          "Deterministic rules compare each dimension. Mass units and concentration denominators are normalized. Salt names are not stripped, release types are not inferred, and partially matching combination medicines are not treated as equivalent.",
        ],
        [
          "3. Understand the result",
          "“Important difference found” means a supplied criterion differs. “Unable to verify” means information or evidence is missing. “Verified criteria match” requires matching details, authenticated catalogue records and scoped equivalence evidence; it is not clinical safety clearance. The included demo catalogue cannot produce that clearance.",
        ],
        [
          "4. Review with your pharmacist",
          "Health checks use a small, documented set of oral ibuprofen label rules plus exact ingredient matches. Unknown brands, cross-allergies and many other risks remain unassessed. Show both packs and your prescription to a licensed professional.",
        ],
      ],
    },
    privacy: {
      label: "YOUR INFORMATION",
      title: "A comparison, without a permanent profile.",
      intro:
        "No account is required. We collect only the information you choose to submit for the comparison.",
      sections: [
        [
          "What is processed",
          "The server receives your medicine entries, optional health context and uploaded packaging image. Remove names, addresses and other personal identifiers from prescriptions before uploading. Data is transmitted to the backend configured for this deployment.",
        ],
        [
          "Retention and clearing",
          "Health profiles and comparison reports are not saved to the database, browser local storage or session storage. Reports stay in page memory until you reload, close the page or use “Clear session” below. Images are processed temporarily and closed after extraction; large multipart uploads may briefly use temporary disk space before cleanup.",
        ],
        [
          "Third parties and logging",
          "Optional reference searches send only the search term to NLM or openFDA; they never receive the health profile or image. No LLM receives your information. The app avoids request-body logging. Deployment operators must configure proxy, hosting, backup and monitoring services consistently with this policy.",
        ],
        [
          "Before a public launch",
          "The operator must provide their identity, privacy contact, applicable retention details and rights process, assess the DPDP framework and deployment jurisdictions, and review security. This development build does not claim regulatory compliance.",
        ],
      ],
    },
    terms: {
      label: "TERMS & HEALTHCARE SAFETY",
      title: "Use this information with a professional.",
      intro:
        "MediVerify is a development-stage medicine-information application. It is not clinically validated or certified.",
      sections: [
        [
          "Appropriate use",
          "Use the comparison to understand label differences and prepare questions for a licensed pharmacist or prescriber. Do not rely on the report for diagnosis, emergency triage, dosing, or independently changing treatment.",
        ],
        [
          "Evidence limits",
          "A matching ingredient or brand name cannot establish interchangeability. The included catalogue contains invented products. The supplementary US sources do not establish Indian approval, availability, bioequivalence or suitability.",
        ],
        [
          "Individual suitability",
          "An absence of findings does not prove safety. Current medicines, allergies, age, pregnancy, breastfeeding, lab results and other circumstances may change a professional assessment. Serious or rapidly worsening symptoms require urgent professional care.",
        ],
        [
          "Release status",
          "This is an MVP for evaluation. Public clinical use requires a licensed Indian data source, clinical governance, security review and determination of applicable medical-device and privacy obligations.",
        ],
      ],
    },
    history: {
      label: "PRIVACY BY DEFAULT",
      title: "Your comparisons are not saved.",
      intro:
        "There is no persistent history or health profile in this release.",
      sections: [
        [
          "Your current report",
          "If you have just run a comparison, you can return to the results while this page session remains open. Reloading or clearing the session removes the report.",
        ],
        [
          "Need a copy?",
          "Use the report’s Print action to save a copy on your own device. Printed reports may contain medicine information; store them thoughtfully.",
        ],
      ],
    },
    sources: {
      label: "SOURCES & COVERAGE",
      title: "Know what’s behind the result.",
      intro:
        "The catalogue is limited. We make uncertainty visible instead of interpreting missing evidence as safety.",
      sections: [
        [
          "Demonstration catalogue",
          "All included branded products are invented and explicitly labelled. They exercise the comparison workflow and never support a real-world clinical recommendation.",
        ],
        [
          "Selected label rules",
          "A small set of sourced ibuprofen oral-tablet rules illustrates evidence-backed safety checking on manually entered information. This is not a comprehensive drug knowledge base. Evidence shows the source update date and the date checked during development; reviews older than 180 days are flagged.",
        ],
        [
          "Supplementary integrations",
          "Optional RxNorm lookup supplies US terminology. RxNorm interaction features were discontinued in January 2024. Optional openFDA lookup requires a configured API key here and supplies label references only. Neither source verifies Indian retail brands or authorizes substitution.",
        ],
        [
          "Indian product coverage",
          "CDSCO publishes approval information. A comprehensive, licensed Indian retail catalogue and an equivalence data feed are not configured. Products not found in the catalogue can be entered manually but remain unverified.",
        ],
      ],
    },
  };
  const p = pages[kind];
  return (
    <main className="container narrow info-page">
      <span className="eyebrow teal">{p.label}</span>
      <h1>{p.title}</h1>
      <p className="lead">{p.intro}</p>
      {p.sections.map(([title, text]) => (
        <section key={title}>
          <h2>{title}</h2>
          <p>{text}</p>
        </section>
      ))}
      {kind === "sources" && (
        <section>
          <h2>Evidence register</h2>
          {sources.isPending ? (
            <p>Loading sources…</p>
          ) : sources.isError ? (
            <p role="alert">Sources could not be loaded. Please retry later.</p>
          ) : (
            sources.data?.map((s) => <EvidenceLink key={s.id} source={s} />)
          )}
          <p>
            <a
              href="https://lhncbc.nlm.nih.gov/RxNav/information/FAQs.html"
              target="_blank"
              rel="noreferrer"
            >
              RxNav coverage and limitations ↗
            </a>{" "}
            ·{" "}
            <a
              href="https://open.fda.gov/terms/"
              target="_blank"
              rel="noreferrer"
            >
              openFDA terms ↗
            </a>{" "}
            ·{" "}
            <a
              href="https://cdsco.gov.in/opencms/opencms/en/Approval_new/Approved-New-Drugs/"
              target="_blank"
              rel="noreferrer"
            >
              CDSCO approval lists ↗
            </a>
          </p>
          <p className="microcopy">
            This product uses publicly available data from the U.S. National
            Library of Medicine (NLM), National Institutes of Health, Department
            of Health and Human Services; NLM is not responsible for the product
            and does not endorse or recommend this or any other product.
          </p>
        </section>
      )}
      {kind === "history" && (
        <Link className="button secondary" to="/results">
          View current report <ArrowRight size={16} />
        </Link>
      )}
    </main>
  );
}

function Medicines() {
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [page, setPage] = useState(1);
  useEffect(() => {
    const t = setTimeout(() => {
      setTerm(q);
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);
  const data = useQuery({
    queryKey: ["catalogue", term, page],
    queryFn: () =>
      api<{ items: Product[]; total: number }>(
        `/api/v1/medicines/search?q=${encodeURIComponent(term)}&page=${page}&page_size=6`,
      ),
  });
  return (
    <main className="container info-page">
      <span className="eyebrow teal">MEDICINE LIBRARY</span>
      <h1>Explore the catalogue.</h1>
      <p className="lead">
        Included products are synthetic examples. Search does not establish a
        medicine’s identity or Indian authorization.
      </p>
      <label className="field library-search">
        Find a product or ingredient
        <div className="input-icon">
          <Search size={18} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search medicines"
          />
        </div>
      </label>
      {data.isPending ? (
        <p role="status">Loading medicines…</p>
      ) : data.isError ? (
        <div className="notice danger" role="alert">
          Could not load the catalogue.{" "}
          <button className="text-button" onClick={() => data.refetch()}>
            Retry
          </button>
        </div>
      ) : (
        <>
          <div className="library-grid">
            {data.data.items.map((p) => (
              <Link
                className="card library-card"
                key={p.product_id}
                to={`/medicines/${p.product_id}`}
              >
                <span className="badge">
                  {p.synthetic ? "SYNTHETIC DEMO" : "CATALOGUE"}
                </span>
                <Pill size={28} />
                <h2>{p.name}</h2>
                <p>
                  {p.ingredients
                    .map((c) => `${c.name} · ${c.strength} ${c.unit}`)
                    .join(" + ")}
                </p>
                <small>
                  {p.form} · {p.route} · {p.release} release
                </small>
                <span className="understated-link">
                  View details <ArrowRight size={15} />
                </span>
              </Link>
            ))}
          </div>
          {data.data.total === 0 && (
            <p>
              No products found. Manual entry is available in the comparison
              workspace.
            </p>
          )}
          <div className="pagination">
            <button
              className="button secondary small"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              Previous
            </button>
            <span>
              Page {page} · {data.data.total} products
            </span>
            <button
              className="button secondary small"
              disabled={page * 6 >= data.data.total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </button>
          </div>
        </>
      )}
    </main>
  );
}

function MedicineDetail() {
  const { id } = useParams();
  const result = useQuery({
    queryKey: ["product", id],
    queryFn: () => api<Product>(`/api/v1/medicines/${encodeURIComponent(id!)}`),
  });
  return (
    <main className="container narrow info-page">
      <Link className="understated-link" to="/medicines">
        ← Back to the library
      </Link>
      {result.isPending ? (
        <p>Loading medicine…</p>
      ) : result.isError ? (
        <p role="alert">This medicine could not be loaded.</p>
      ) : (
        <>
          <h1>{result.data.name}</h1>
          <div className="notice">
            {result.data.synthetic
              ? "Synthetic demonstration product. Not a real brand or clinical recommendation."
              : "Product evidence must be reviewed within its scope."}
          </div>
          <section>
            <h2>Product details</h2>
            <p>
              {result.data.ingredients
                .map(
                  (c) =>
                    `${c.name} · ${c.strength} ${c.unit} / ${c.per} ${c.basis} · salt: ${c.salt || "unknown"}`,
                )
                .join(" + ")}
            </p>
            <p>
              {result.data.form} · {result.data.route} · {result.data.release}{" "}
              release
            </p>
            <p>Manufacturer: {result.data.manufacturer || "Unverified"}</p>
            <p>Product identifier: {result.data.identifier || "Unverified"}</p>
          </section>
          <EvidenceLink source={result.data.evidence} />
          <Link className="button primary" to="/compare">
            Compare medicines <ArrowRight size={16} />
          </Link>
        </>
      )}
    </main>
  );
}

export default function App() {
  const [report, setReport] = useState<Report | null>(null);
  const [menu, setMenu] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const config = useQuery({
    queryKey: ["config"],
    queryFn: () =>
      api<{ app_name: string; demo_mode: boolean }>("/api/v1/config"),
  });
  const name =
    config.data?.app_name || import.meta.env.VITE_APP_NAME || "MediVerify";
  useEffect(() => {
    window.scrollTo(0, 0);
    setMenu(false);
  }, [location.pathname]);
  useEffect(() => {
    document.title = `${name} — clarity before you switch`;
  }, [name]);
  function clear() {
    setReport(null);
    navigate("/");
    window.location.reload();
  }
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            <span>
              <ShieldCheck size={24} />
            </span>
            {name}
            <sup>INDIA</sup>
          </Link>
          <button
            className="menu-toggle icon-button"
            type="button"
            aria-label="Toggle navigation"
            aria-expanded={menu}
            onClick={() => setMenu(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
          <nav className={menu ? "open" : ""} aria-label="Main navigation">
            <NavLink to="/compare">Compare medicines</NavLink>
            <NavLink to="/how-it-works">How it works</NavLink>
            <NavLink to="/medicines">Medicine library</NavLink>
            <NavLink to="/sources">Sources & safety</NavLink>
          </nav>
          <span className="header-note">
            <LockKeyhole size={14} /> Private by default
          </span>
        </div>
      </header>
      <div className="mode-bar">
        <div className="container">
          {config.isError ? (
            <span>
              Backend connection unavailable. Some features may not work.
            </span>
          ) : config.data?.demo_mode === false ? (
            <span>
              Limited catalogue · Product identity and clinical suitability
              require professional review.
            </span>
          ) : (
            <span>
              <b>DEMONSTRATION MODE</b> Explore the workflow with synthetic
              products. Not for treatment decisions.
            </span>
          )}
          <Link to="/sources">
            Understand the limits <ArrowUpRight size={13} />
          </Link>
        </div>
      </div>
      <div id="main-content" tabIndex={-1}>
        <Routes>
          <Route path="/" element={<Landing name={name} />} />
          <Route
            path="/compare"
            element={
              <Workspace
                initial={report}
                demoMode={config.data?.demo_mode !== false}
                onReport={(r) => {
                  setReport(r);
                  navigate("/results");
                }}
              />
            }
          />
          <Route path="/results" element={<Results report={report} />} />
          {["how-it-works", "sources", "privacy", "terms", "history"].map(
            (kind) => (
              <Route
                key={kind}
                path={`/${kind}`}
                element={<InfoPage kind={kind} />}
              />
            ),
          )}
          <Route path="/medicines" element={<Medicines />} />
          <Route path="/medicines/:id" element={<MedicineDetail />} />
          <Route
            path="*"
            element={
              <main className="container empty-state">
                <h1>Page not found</h1>
                <Link to="/">Return home</Link>
              </main>
            }
          />
        </Routes>
      </div>
      <footer>
        <div className="container">
          <div className="footer-top">
            <Link className="brand" to="/">
              <span>
                <ShieldCheck size={21} />
              </span>
              {name}
            </Link>
            <p>More clarity. More informed conversations.</p>
            <div>
              <Link to="/privacy">Privacy</Link>
              <Link to="/terms">Terms & safety</Link>
              <Link to="/history">History</Link>
              <button className="text-button" onClick={clear}>
                Clear session
              </button>
            </div>
          </div>
          <div className="footer-bottom">
            <p>
              Medicine information only. Always consult a licensed healthcare
              professional before changing a prescription.
            </p>
            <span>Designed for India · MVP</span>
          </div>
        </div>
      </footer>
    </>
  );
}
