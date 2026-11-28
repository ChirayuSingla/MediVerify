import re
import unicodedata
from decimal import Decimal
from ..schemas import Component


def normalize(value: str | None) -> str:
    value = unicodedata.normalize("NFKC", value or "").casefold()
    return re.sub(r"\s+", " ", value).strip()


def ingredient_name(value: str) -> str:
    # Exact terminology aliases only; never remove salt names or use fuzzy identity.
    return {"acetaminophen": "paracetamol"}.get(normalize(value), normalize(value))


def strength_key(c: Component):
    if c.strength is None or c.unit is None:
        return None
    mass = {"g": Decimal(1000), "mg": Decimal(1), "mcg": Decimal("0.001")}
    if c.unit in mass:
        return ("mass", c.strength * mass[c.unit] / c.per, c.basis)
    return (c.unit, c.strength / c.per, c.basis)


def strength_text(c: Component) -> str:
    if c.strength is None or c.unit is None:
        return "Not supplied"
    return f"{Decimal(c.strength).normalize():f} {c.unit} / {Decimal(c.per).normalize():f} {c.basis}"
