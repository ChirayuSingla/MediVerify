from sqlalchemy import select, or_, and_
from ..catalog import evidence, product_view
from ..models import Product, Source, EquivalenceEvidence
from ..schemas import Check, MedicineInput
from .normalize import normalize, ingredient_name, strength_key, strength_text


def compare(a: MedicineInput, b: MedicineInput, db):
    checks = []

    def add(name, left, right, known=True, equal=None, note="Compared from the details you confirmed."):
        status = "unknown" if not known else ("match" if (left == right if equal is None else equal) else "difference")
        checks.append(
            Check(
                dimension=name,
                prescribed=str(left or "Not supplied"),
                alternative=str(right or "Not supplied"),
                status=status,
                explanation=note,
            )
        )

    aa = {ingredient_name(c.name): c for c in a.ingredients}
    bb = {ingredient_name(c.name): c for c in b.ingredients}
    unique = len(aa) == len(a.ingredients) and len(bb) == len(b.ingredients)
    add("Active ingredients", ", ".join(sorted(aa)), ", ".join(sorted(bb)), bool(aa and bb) and unique)
    add("Ingredient count", len(aa), len(bb), bool(aa and bb) and unique)
    names_match = aa.keys() == bb.keys() and bool(aa) and unique
    add(
        "Salt forms",
        "; ".join(f"{n}: {c.salt or 'unknown'}" for n, c in sorted(aa.items())),
        "; ".join(f"{n}: {c.salt or 'unknown'}" for n, c in sorted(bb.items())),
        names_match and all(c.salt for c in [*aa.values(), *bb.values()]),
        equal=names_match and all(normalize(aa[n].salt) == normalize(bb[n].salt) for n in aa),
    )
    add(
        "Strength",
        "; ".join(f"{n}: {strength_text(c)}" for n, c in sorted(aa.items())),
        "; ".join(f"{n}: {strength_text(c)}" for n, c in sorted(bb.items())),
        names_match and all(strength_key(c) is not None for c in [*aa.values(), *bb.values()]),
        equal=names_match and all(strength_key(aa[n]) == strength_key(bb[n]) for n in aa),
        note="Mass units and concentration denominators are normalized. Dose schedules are not assessed.",
    )
    for name, field in [("Dosage form", "form"), ("Route", "route"), ("Release mechanism", "release")]:
        x, y = normalize(getattr(a, field)), normalize(getattr(b, field))
        add(name, x, y, bool(x and y))

    verified = []
    demo = False
    sources = []
    for supplied in (a, b):
        product = db.get(Product, supplied.product_id) if supplied.product_id else None
        if not product:
            verified.append(False)
            continue
        demo = demo or product.synthetic
        canonical = product_view(product, db)
        sources.append(canonical.evidence)
        fields = {"name", "ingredients", "form", "route", "release", "product_id"}
        verified.append(
            not product.synthetic
            and not canonical.evidence.stale
            and canonical.model_dump(include=fields) == supplied.model_dump(include=fields)
        )
    identity = Check(
        dimension="Product identity & equivalence evidence",
        prescribed="Unverified",
        alternative="Unverified",
        status="unknown",
        explanation="User-entered details and synthetic catalogue entries do not verify product authorization or interchangeability.",
        evidence=sources,
    )
    if all(verified):
        eq = db.scalar(
            select(EquivalenceEvidence).where(
                or_(
                    and_(
                        EquivalenceEvidence.original_id == a.product_id,
                        EquivalenceEvidence.alternative_id == b.product_id,
                    ),
                    and_(
                        EquivalenceEvidence.original_id == b.product_id,
                        EquivalenceEvidence.alternative_id == a.product_id,
                    ),
                )
            )
        )
        if eq:
            src = evidence(db.get(Source, eq.source_id))
            if not src.synthetic and not src.stale:
                identity = Check(
                    dimension=identity.dimension,
                    prescribed=a.product_id,
                    alternative=b.product_id,
                    status="match",
                    explanation=eq.scope,
                    evidence=[src],
                )
                sources.append(src)
    checks.append(identity)
    status = "UNABLE_TO_VERIFY"
    if any(c.status == "difference" for c in checks):
        status = "IMPORTANT_DIFFERENCE_FOUND"
    elif all(c.status == "match" for c in checks):
        status = "VERIFIED_CRITERIA_MATCH"
    return checks, status, demo, list({s.id: s for s in sources}.values())
