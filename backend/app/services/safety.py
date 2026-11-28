import re
from sqlalchemy import select
from ..catalog import evidence
from ..models import SafetyRule, Product
from ..schemas import Finding, SafetyReport
from .normalize import ingredient_name, normalize
from .identity import current_ingredients


def medication_name(value: str):
    # Accept an exact ingredient optionally followed by strength; never infer unknown brands.
    return ingredient_name(re.sub(r"\s+\d+(?:\.\d+)?\s*(?:mg|mcg|g|iu)(?:\s.*)?$", "", normalize(value)))


def safety_check(medicines, patient, db):
    findings = []
    unresolved = [
        "This is a limited rule set, not a complete interaction or contraindication screen. No finding does not mean safe.",
        "Inactive ingredients, class cross-allergies, doses, duration, laboratory results and unknown brands are not fully assessed.",
    ]
    synthetic = any(m.product_id and (p := db.get(Product, m.product_id)) and p.synthetic for m in medicines)
    if synthetic:
        return SafetyReport(
            findings=[],
            unresolved=[
                "Synthetic medicines selected: patient-specific clinical rules are disabled. Demo records cannot support treatment decisions.",
                *unresolved,
            ],
        )
    names = {ingredient_name(c.name) for m in medicines for c in m.ingredients}
    currents, unassessed = current_ingredients(patient.current_medicines, db, medication_name)
    allergies = {ingredient_name(v) for v in patient.allergies}
    conditions = {normalize(v) for v in patient.conditions}
    for name in sorted(names & currents):
        findings.append(
            Finding(
                category="duplicate_ingredient",
                message_key="duplicate_ingredient",
                affected=name,
                explanation="This entered ingredient also appears in your current medicine list.",
                severity="review",
                patient_factor="Current medicine list",
                next_step="Ask a pharmacist to reconcile the intended replacement and your current medicines.",
                uncertainty="Exact text match to user-supplied information; dose, product identity and actual concurrent use are unverified.",
            )
        )
    for name in sorted(names & allergies):
        findings.append(
            Finding(
                category="allergy_match",
                message_key="allergy_match",
                affected=name,
                explanation="An entered active ingredient matches a reported allergy or previous reaction.",
                severity="review",
                patient_factor="Reported allergy",
                next_step="Discuss the reported reaction with your prescriber before considering a replacement.",
                uncertainty="A reported text match is not a confirmed diagnosis; excipients and cross-reactions remain unassessed.",
            )
        )
    rules = db.scalars(select(SafetyRule)).all()
    covered = set()
    for rule in rules:
        name = ingredient_name(rule.ingredient.name)
        # Clinical scope is deliberately restricted to oral tablets for the current label corpus.
        relevant = any(
            m.route == "oral" and m.form == "tablet" and name in {ingredient_name(c.name) for c in m.ingredients}
            for m in medicines
        )
        if not relevant:
            continue
        covered.add(name)
        triggers = set(rule.triggers)
        triggered = {
            "always": True,
            "medicine": bool(triggers & currents),
            "allergy": bool(triggers & allergies),
            "condition": bool(triggers & conditions),
            "pregnancy": patient.pregnancy == "yes",
            "breastfeeding": patient.breastfeeding == "yes",
            "age": patient.age is not None and patient.age >= int(rule.triggers[0])
            if rule.trigger_type == "age"
            else False,
        }.get(rule.trigger_type, False)
        if not triggered:
            continue
        src = evidence(rule.source)
        if src.synthetic:
            continue
        findings.append(
            Finding(
                category=rule.category,
                message_key=rule.id,
                affected=name,
                explanation=rule.explanation,
                severity=rule.severity,
                patient_factor=rule.trigger_type,
                next_step=rule.next_step,
                evidence=[src],
                uncertainty=f"{rule.scope} Product identity and applicability require professional confirmation."
                + (" Evidence review is overdue." if src.stale else ""),
            )
        )
    for name in sorted(names - covered):
        unresolved.append(f"No curated clinical rules are available for {name} in the supplied form and route.")
    for field, label in [
        ("allergies", "Allergies / prior reactions"),
        ("conditions", "Conditions"),
        ("current_medicines", "Current medicines"),
    ]:
        if not getattr(patient, field) and getattr(patient, field + "_answer") != "no":
            unresolved.append(f"{label} not supplied; absence has not been confirmed.")
    if patient.age is None:
        unresolved.append("Age not supplied; age-related checks are incomplete.")
    if patient.pregnancy == "unknown":
        unresolved.append("Pregnancy status not supplied.")
    if patient.breastfeeding == "unknown":
        unresolved.append("Breastfeeding status not supplied.")
    unresolved.append(
        "All listed medicines and conditions still require a pharmacist review, including entries not matched by these rules."
    )
    return SafetyReport(findings=findings, unresolved=unresolved, unassessed_medicines=unassessed)
