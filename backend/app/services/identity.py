"""Resolve current medicine names only against exact, fresh, non-synthetic records."""

from sqlalchemy import select
from ..catalog import evidence
from ..models import Product, Ingredient, Source
from .normalize import ingredient_name, normalize


def current_ingredients(entries, db, strip_dose):
    known = {ingredient_name(i.name) for i in db.scalars(select(Ingredient)).all()}
    products = db.scalars(select(Product).where(Product.synthetic.is_(False))).all()
    names, unassessed = set(), []
    for entry in entries:
        name = strip_dose(entry)
        if name in known:
            names.add(name)
            continue
        matches = [p for p in products if normalize(p.name) == normalize(entry)]
        if (
            len(matches) == 1
            and not (source := evidence(db.get(Source, matches[0].source_id))).stale
            and not source.synthetic
        ):
            names.update(ingredient_name(c.ingredient.name) for c in matches[0].components)
        else:
            unassessed.append(entry)
    return names, unassessed
