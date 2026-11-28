from typing import Literal
from pydantic import BaseModel, Field
from .schemas import ProductView, StrictModel


class ResolveRequest(StrictModel):
    name: str = Field(min_length=2, max_length=120)


class Reading(BaseModel):
    value: str
    confidence: float = Field(ge=0, le=1)


class MedicineReading(BaseModel):
    page: int
    name: Reading
    strength: Reading | None = None
    frequency: Reading | None = None
    duration: Reading | None = None
    food: Reading | None = None
    dose: Reading | None = None
    original_line: str
    candidates: list[ProductView] = Field(default_factory=list)
    confirmed: Literal[False] = False


class DocumentReading(BaseModel):
    kind: Literal["prescription", "packaging", "uncertain"]
    provider: str
    handwriting_supported: bool
    pages: int
    medicines: list[MedicineReading]
    warnings: list[str]
    status: Literal["review_required", "manual_required"]
