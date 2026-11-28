from datetime import date, timedelta
import pytest
from app.schemas import Component, MedicineInput
from app.services.normalize import normalize, ingredient_name, strength_key
from app.services.comparison import compare
from app.models import Product, Source, ProductIngredient, Ingredient, EquivalenceEvidence
from app.catalog import product_view
from sqlalchemy import select


def altered(med, **kwargs):
    return med.model_copy(update=kwargs, deep=True)


def test_normalization_preserves_salt():
    assert normalize("  Metformin   Hydrochloride ") == "metformin hydrochloride"
    assert ingredient_name("Acetaminophen") == "paracetamol"
    assert ingredient_name("metoprolol tartrate") != ingredient_name("metoprolol succinate")


@pytest.mark.parametrize("amount,unit", [("0.4", "g"), ("400000", "mcg"), ("400", "mg")])
def test_mass_normalization(amount, unit):
    assert strength_key(Component(name="x", strength=amount, unit=unit)) == strength_key(
        Component(name="x", strength=400, unit="mg")
    )


def test_concentration_basis():
    a = Component(name="x", strength=100, unit="mg", per=5, basis="ml")
    assert strength_key(a) == strength_key(Component(name="x", strength=20, unit="mg", per=1, basis="ml"))
    assert strength_key(a) != strength_key(Component(name="x", strength=20, unit="mg"))


def test_matching_user_details_cannot_verify_identity(db, med):
    checks, status, *_ = compare(med, med, db)
    assert status == "UNABLE_TO_VERIFY"
    assert checks[-1].status == "unknown"


@pytest.mark.parametrize("field,value", [("form", "capsule"), ("route", "topical"), ("release", "extended")])
def test_formulation_differences(db, med, field, value):
    assert compare(med, altered(med, **{field: value}), db)[1] == "IMPORTANT_DIFFERENCE_FOUND"


def test_strength_mismatch(db, med):
    b = altered(med)
    b.ingredients[0].strength = 600
    assert compare(med, b, db)[1] == "IMPORTANT_DIFFERENCE_FOUND"


def test_combination_count_and_identity(db, med):
    b = altered(med)
    b.ingredients.append(Component(name="caffeine", strength=65, unit="mg", salt="base"))
    checks, status, *_ = compare(med, b, db)
    assert status == "IMPORTANT_DIFFERENCE_FOUND"
    assert next(c for c in checks if c.dimension == "Ingredient count").status == "difference"


def test_salt_difference(db, med):
    b = altered(med)
    b.ingredients[0].salt = "different salt"
    assert compare(med, b, db)[1] == "IMPORTANT_DIFFERENCE_FOUND"


def test_unknown_fields_never_match(db, med):
    b = altered(med, release=None)
    b.ingredients[0].salt = None
    b.ingredients[0].strength = None
    checks, status, *_ = compare(b, b, db)
    assert status == "UNABLE_TO_VERIFY"
    assert sum(c.status == "unknown" for c in checks) == 4


def test_unknown_ingredients(db):
    m = MedicineInput(name="unknown", confirmed=True)
    assert compare(m, m, db)[1] == "UNABLE_TO_VERIFY"


def test_cannot_forge_trusted_flags(client, med):
    data = med.model_dump(mode="json")
    data["verified"] = True
    assert client.post("/api/v1/comparisons", json={"prescribed": data, "alternative": data}).status_code == 422


def test_demo_stays_unverified(db):
    a = product_view(db.get(Product, "demo-para-500-a"), db)
    m = MedicineInput(**a.model_dump(exclude={"synthetic", "manufacturer", "identifier", "evidence"}))
    assert compare(m, m, db)[1:3] == ("UNABLE_TO_VERIFY", True)


def test_verified_evidence_and_tampered_details(db):
    src = Source(
        id="test-evidence",
        name="Test fixture only",
        url="https://example.org/fixture",
        retrieved_at=date.today(),
        scope="Synthetic test of evidence gate",
        synthetic=False,
    )
    db.add(src)
    db.flush()
    ingredient = db.scalar(select(Ingredient).where(Ingredient.name == "ibuprofen"))
    for id in ["fixture-a", "fixture-b"]:
        p = Product(id=id, name=id, form="tablet", route="oral", release="immediate", source_id=src.id, synthetic=False)
        p.components.append(ProductIngredient(ingredient_id=ingredient.id, salt="base", strength=400, unit="mg"))
        db.add(p)
    db.flush()
    db.add(
        EquivalenceEvidence(
            original_id="fixture-a", alternative_id="fixture-b", source_id=src.id, scope="Test fixture scope"
        )
    )
    db.commit()
    excluded = {"synthetic", "manufacturer", "identifier", "evidence"}
    a, b = [
        MedicineInput(**product_view(db.get(Product, id), db).model_dump(exclude=excluded))
        for id in ["fixture-a", "fixture-b"]
    ]
    assert compare(a, b, db)[1] == "VERIFIED_CRITERIA_MATCH"
    b.name = "Edited label"
    assert compare(a, b, db)[1] == "UNABLE_TO_VERIFY"
    b.name = "fixture-b"
    src.retrieved_at = date.today() - timedelta(days=181)
    db.commit()
    assert compare(a, b, db)[1] == "UNABLE_TO_VERIFY"
