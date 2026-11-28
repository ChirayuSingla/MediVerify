from datetime import date
from sqlalchemy import select, func, or_
from .config import settings
from .models import Product, Source, Ingredient, ProductIngredient
from .schemas import Component, Evidence, ProductView


def evidence(source: Source) -> Evidence:
    return Evidence(
        id=source.id,
        name=source.name,
        url=source.url,
        retrieved_at=source.retrieved_at,
        updated_at=source.updated_at,
        scope=source.scope,
        synthetic=source.synthetic,
        stale=(date.today() - source.retrieved_at).days > settings().source_max_age_days,
    )


def product_view(product: Product, db) -> ProductView:
    return ProductView(
        product_id=product.id,
        name=product.name,
        form=product.form,
        route=product.route,
        release=product.release,
        ingredients=[
            Component(name=c.ingredient.name, salt=c.salt, strength=c.strength, unit=c.unit, per=c.per, basis=c.basis)
            for c in product.components
        ],
        synthetic=product.synthetic,
        manufacturer=product.manufacturer,
        identifier=product.identifier,
        evidence=evidence(db.get(Source, product.source_id)),
    )


def search(db, q: str, page: int = 1, page_size: int = 10):
    # Escape LIKE metacharacters; search is parameterized and never a SQL fragment.
    term = q.casefold().replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    term = f"%{term}%"
    ingredient_products = (
        select(ProductIngredient.product_id).join(Ingredient).where(func.lower(Ingredient.name).like(term, escape="\\"))
    )
    query = select(Product).where(
        or_(func.lower(Product.name).like(term, escape="\\"), Product.id.in_(ingredient_products))
    )
    if not settings().demo_mode:
        query = query.where(Product.synthetic.is_(False))
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    products = db.scalars(query.order_by(Product.name).offset((page - 1) * page_size).limit(page_size)).all()
    return [product_view(p, db) for p in products], total
