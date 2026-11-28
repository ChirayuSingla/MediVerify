# Privacy, security and clinical release considerations

## Implemented data handling

- No accounts, saved patient profiles, persistent comparison history, sessionStorage, analytics SDK or LLM calls. LocalStorage holds only the interface language preference, never health information.
- Optional health context is submitted only to the configured FastAPI backend for the current request. It is not written to catalogue tables. Report references cannot retrieve data.
- Browser memory holds the current report, form entries and reviewed transcriptions across language changes and navigation. Reloading, closing or Clear session removes them. Reports do not repeat the whole health profile. Raw image previews are released when the picker is unmounted.
- Packaging images accept only decoded PNG/JPEG/WebP, validated against MIME/signature, limited to 5 MB and 12 million pixels, with animation rejected. EXIF orientation is applied; metadata is not retained as a persistent artifact. OCR has a 12-second timeout. Arbitrary filenames and URLs are not used.
- Multipart processing may spool to temporary disk; handles close in a `finally` block. Tesseract creates temporary files and cleans up its own work. Compose uses a bounded tmpfs for `/tmp`, so no upload volume persists.
- Health responses are `no-store`. Validation errors omit submitted values. Access logging is disabled in the provided Uvicorn and Nginx launch. Deployers must also disable/redact upstream proxy/APM request capture.
- External reference lookup is opt-in and receives a medicine search term only. No profile/image is sent to external drug providers.
- The separate Google Vision adapter receives page pixels only after explicit per-upload consent. Documents can contain incidental identifiers; users can crop images before reading. Local printed OCR sends nothing to a cloud provider. See [provider handling and release requirements](UX_REDESIGN.md).
- PDFs are limited to four pages and 5 MB per file, rendered by bounded Poppler subprocesses in a temporary directory and deleted. Encrypted PDFs are rejected. Speech uses matching device-local voices only.

## Deployment protections and limits

SQLAlchemy parameterization, strict input schemas, upload bounds before parsing, fixed outbound provider hosts, CORS origin allowlists, response encoding, browser CSP in Compose, non-root containers, a read-only backend filesystem, a bounded temporary filesystem, request throttling and limited backend concurrency are included.

The in-process limiter is not a distributed anti-abuse system. In Compose, Nginx enforces a per-IP edge limit and the private backend sees proxy traffic as one client; its cap is a secondary aggregate safeguard. Configure trusted proxies carefully; never blindly trust client-supplied forwarded headers. Enforce TLS and HSTS at the actual HTTPS edge, edge body/connection limits, distributed quotas, dependency monitoring and infrastructure patching before exposing the service. Test compressed/slow uploads, concurrent OCR, proxy identity and failure recovery in the deployment environment.

No public clinical service has been certified, audited or authorized by this implementation. A disclaimer alone does not decide whether software is a regulated medical device.

## India-specific review

Consult the official [MeitY data protection framework](https://www.meity.gov.in/data-protection-framework) and [Digital Personal Data Protection Rules, 2025 notification](https://www.meity.gov.in/static/uploads/2025/11/53450e6e5dc0bfa85ebd78686cadad39.pdf). Commencement and transition dates must be checked for the planned launch date; do not assume all duties began on the same day. This document is an engineering release checklist, not a determination of legal compliance.

Before launch, obtain qualified advice on the operator's role, valid notice/consent or applicable basis, data minimization and purpose limitation, processors and hosting geography, security safeguards, breach handling, grievance/rights channels, deletion, and applicable child/guardian requirements. The public privacy page must identify the actual operator and contact details. Do not add identifiers or patient persistence without a new design review. Consent for optional saved histories would need to be specific, revocable and coupled with authenticated ownership and deletion controls.

Review intended use and claims with a medical-device specialist against the applicable Indian framework and [CDSCO medical-device information](https://www.cdsco.gov.in/opencms/opencms/en/Medical-Device-Diagnostics/Medical-Device-Diagnostics/). Patient-specific decision support and medicine-substitution claims may affect classification and obligations. Determine what clinical evidence, quality processes, approvals or licences apply; none is claimed here.

## Clinical boundaries

Product equivalence and patient safety are separate. A criterion match is not a prescription, a recommendation to switch or proof of bioequivalence. A different strength, route, formulation, salt or ingredient combination is surfaced explicitly. Missing information never becomes a positive clearance. Synthetic products never support clinical recommendations.

The safety corpus is intentionally small and includes only scoped, cited label content and exact user-entry matches. It does not comprehensively assess all interactions, allergies, excipients, contraindications, ages, pregnancy stages, dosing, duration, kidney/liver function, laboratory results or clinical history. Confirmed user input is not authenticated product identity. Reports advise professional review, not starting/stopping/changing a prescribed medicine. Urgent warning guidance is conditional on symptoms actually being present.

Clinical governance, licensed data coverage, validation with representative Indian products and users, accessibility review, incident handling and independent security testing remain release gates for real patient use.
