from datetime import date
from decimal import Decimal
from sqlalchemy import Boolean, Date, ForeignKey, JSON, Numeric, String, Text, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .db import Base


class Source(Base):
    __tablename__ = "sources"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    url: Mapped[str] = mapped_column(Text)
    retrieved_at: Mapped[date] = mapped_column(Date)
    updated_at: Mapped[date | None] = mapped_column(Date, nullable=True)
    scope: Mapped[str] = mapped_column(Text)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=False)


class Ingredient(Base):
    __tablename__ = "ingredients"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    aliases: Mapped[list] = mapped_column(JSON, default=list)


class Product(Base):
    __tablename__ = "products"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    name: Mapped[str] = mapped_column(String(160), index=True)
    manufacturer: Mapped[str | None] = mapped_column(String(160), nullable=True)
    identifier: Mapped[str | None] = mapped_column(String(160), nullable=True)
    form: Mapped[str | None] = mapped_column(String(60), nullable=True)
    route: Mapped[str | None] = mapped_column(String(60), nullable=True)
    release: Mapped[str | None] = mapped_column(String(60), nullable=True)
    synthetic: Mapped[bool] = mapped_column(Boolean, default=True)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"))
    components: Mapped[list["ProductIngredient"]] = relationship(cascade="all, delete-orphan", lazy="selectin")


class ProductIngredient(Base):
    __tablename__ = "product_ingredients"
    __table_args__ = (UniqueConstraint("product_id", "ingredient_id"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[str] = mapped_column(ForeignKey("products.id", ondelete="CASCADE"), index=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), index=True)
    ingredient: Mapped[Ingredient] = relationship(lazy="joined")
    salt: Mapped[str | None] = mapped_column(String(120), nullable=True)
    strength: Mapped[Decimal | None] = mapped_column(Numeric(16, 6), nullable=True)
    unit: Mapped[str | None] = mapped_column(String(20), nullable=True)
    per: Mapped[Decimal] = mapped_column(Numeric(16, 6), default=1)
    basis: Mapped[str] = mapped_column(String(20), default="unit")


class SafetyRule(Base):
    __tablename__ = "safety_rules"
    id: Mapped[str] = mapped_column(String(80), primary_key=True)
    ingredient_id: Mapped[int] = mapped_column(ForeignKey("ingredients.id"), index=True)
    ingredient: Mapped[Ingredient] = relationship(lazy="joined")
    category: Mapped[str] = mapped_column(String(60))
    trigger_type: Mapped[str] = mapped_column(String(40))
    triggers: Mapped[list] = mapped_column(JSON)
    explanation: Mapped[str] = mapped_column(Text)
    severity: Mapped[str] = mapped_column(String(40))
    next_step: Mapped[str] = mapped_column(Text)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"))
    source: Mapped[Source] = relationship(lazy="joined")
    scope: Mapped[str] = mapped_column(Text)


class EquivalenceEvidence(Base):
    __tablename__ = "equivalence_evidence"
    id: Mapped[int] = mapped_column(primary_key=True)
    original_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    alternative_id: Mapped[str] = mapped_column(ForeignKey("products.id"), index=True)
    source_id: Mapped[str] = mapped_column(ForeignKey("sources.id"))
    scope: Mapped[str] = mapped_column(Text)
