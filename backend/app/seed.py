import json
from datetime import date
from pathlib import Path
from sqlalchemy import select
from .config import settings
from .db import SessionLocal
from .models import Source, Ingredient, Product, ProductIngredient, SafetyRule


def seed(db):
    data = json.loads((Path(__file__).parent / "data" / "catalogue.json").read_text())
    for item in data["sources"]:
        values = {
            **item,
            "retrieved_at": date.fromisoformat(item["retrieved_at"]),
            "updated_at": date.fromisoformat(item["updated_at"]) if item["updated_at"] else None,
        }
        if not db.get(Source, item["id"]):
            db.add(Source(**values))
    db.flush()
    ingredients = {}
    for item in data["ingredients"]:
        record = db.scalar(select(Ingredient).where(Ingredient.name == item["name"]))
        if not record:
            record = Ingredient(**item)
            db.add(record)
            db.flush()
        ingredients[item["name"]] = record.id
    if settings().demo_mode:
        for item in data["products"]:
            if db.get(Product, item["id"]):
                continue
            values = {k: v for k, v in item.items() if k != "ingredients"}
            product = Product(**values, synthetic=True, source_id="demo", manufacturer="Synthetic demonstration")
            for c in item["ingredients"]:
                product.components.append(
                    ProductIngredient(
                        ingredient_id=ingredients[c["name"]], **{k: v for k, v in c.items() if k != "name"}
                    )
                )
            db.add(product)
    for rule in data["rules"]:
        values = {
            **{k: v for k, v in rule.items() if k != "ingredient"},
            "ingredient_id": ingredients[rule["ingredient"]],
            "source_id": "ibuprofen-label",
            "scope": "Limited oral-tablet label screen; based on user-confirmed ingredients, not authenticated product identification.",
        }
        record = db.get(SafetyRule, rule["id"])
        if record is None:
            db.add(SafetyRule(**values))
        elif record.source_id == "ibuprofen-label":
            # This small, version-controlled rule namespace is owned by the seed.
            # Imported provider rules must use their own identifiers and provenance.
            for key, value in values.items():
                setattr(record, key, value)
    db.commit()


if __name__ == "__main__":
    with SessionLocal() as db:
        seed(db)
    print("Catalogue initialized. Synthetic products are explicitly marked.")
