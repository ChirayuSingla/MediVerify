# Evidence and integrations

Research/retrieval date: 29 October 2026. Facts are scoped to their sources, not presumed applicable to all Indian products. There is no comprehensive Indian coverage claim.

## Curated rules

The included factual rules are paraphrased from [DailyMed's ibuprofen oral tablet label](https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid=2b470e48-c23c-4f5c-916a-d38d8518896b), shown as updated 21 October 2024. The normalized rule records live in `backend/app/data/catalogue.json`, not branching clinical facts in service code. The tests reference those same source-backed records.

Implemented scope: oral tablets only; warfarin interaction, specified hypersensitivity history, CABG context, kidney precaution, pregnancy/nursing review, older-age screening, selected adverse reactions and urgent warning signs. No probabilities, dose advice or substitution clearance are generated. The age screen uses the label’s geriatric-use threshold of 65 years. Exact text triggers miss synonyms and unknown brands; every report remains incomplete.

The development source review is not clinician approval. Before clinical release, a qualified reviewer must validate rule semantics, regional applicability, severity labels and update schedules. Source retrieval freshness is separate from the publisher's update date. References older than the configured review interval are flagged. Stale equivalence evidence cannot produce a verified match. Stale safety information remains a visible caution with an overdue-review flag, not a safety clearance.

All branded catalogue entries are invented. `demo` provenance has no fabricated external URL. Synthetic-product selection suppresses patient-specific clinical findings, including after label edits. No equivalence records are seeded.

## Provider adapters

`DrugProvider.lookup` returns availability, bounded references and explicit limitations. `CachedTransport` uses fixed HTTPS hosts, a five-second timeout, two attempts, a shared two-requests/second process throttle, and a bounded 12-hour memory cache. No personal health context is sent. A lookup outage does not affect deterministic comparison. Multi-replica deployments need shared rate limiting and quota accounting.

| Source | Access, terms and implemented use |
|---|---|
| RxNorm / RxNav | Fixed `/REST/drugs.json` terminology lookup. The ordinary non-proprietary API is free and generally does not require a licence; proprietary functions have separate requirements and are not used. Published default limit is 20 requests/sec/IP; 12â€“24-hour caching is recommended. Adapter uses a much lower process limit. Primarily US terminology; no Indian authorization claim. |
| openFDA | Fixed `/drug/label.json` label-reference lookup. This implementation requires a server API key. Authentication documentation states 240 requests/minute and 120,000/day with a key; it also lists a smaller no-key allowance, but we do not rely on anonymous access. Terms permit generally unrestricted data use subject to caveats. This is supplementary information, not a medical-care decision source. |
| CDSCO / SUGAM | Official approval lists were inspected. A supported comprehensive retail-catalogue API, authentication contract and reuse permission were not established. Adapter intentionally reports unavailable. Do not scrape or treat approval lists as a complete brand catalogue. |

Primary documentation:

- [RxNav API documentation and attribution](https://lhncbc.nlm.nih.gov/RxNav/APIs/index.html)
- [RxNav terms and limits](https://lhncbc.nlm.nih.gov/RxNav/TermsofService.html)
- [RxNav FAQ: interactions discontinued 2 January 2024](https://lhncbc.nlm.nih.gov/RxNav/information/FAQs.html)
- [openFDA authentication and quotas](https://open.fda.gov/apis/authentication/)
- [openFDA terms](https://open.fda.gov/terms/)
- [openFDA drug label endpoint](https://open.fda.gov/apis/drug/label/how-to-use-the-endpoint/)
- [CDSCO approved new drugs](https://www.cdsco.gov.in/opencms/opencms/en/Approval_new/Approved-New-Drugs/)
- [SUGAM public approvals](https://www.cdscoonline.gov.in/CDSCO/cdscoDrugs/)

Required NLM attribution is displayed on the Sources page. No NLM/FDA logos, endorsements or certification claims are used.

## Adding a real catalogue

1. Obtain contractual developer access, permitted-use/redistribution terms, region coverage, quotas and update guarantees from the provider.
2. Implement a provider adapter with authentication kept server-side, explicit source provenance, bounded retries and a quota-aware cache.
3. Import normalized ingredients, salts, strengths, denominator bases, forms, routes and release mechanisms into a staging database. Preserve original product identifiers and manufacturer information.
4. Have clinical/data reviewers resolve ambiguous mappings and validate product identity. Search similarity cannot confer trusted identity.
5. Add scoped equivalence evidence only where supported by an actual authority or approved source. Matching composition is not enough.
6. Add source-grounded tests and a monitored revalidation schedule. Disable expired/withdrawn records and publish limitations.

No credentials for a licensed Indian catalogue were supplied. Optional LLM explanation integration is deferred; the complete core workflow uses deterministic text and rules with no model dependency.
