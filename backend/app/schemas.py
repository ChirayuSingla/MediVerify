from datetime import date, datetime
from decimal import Decimal
from typing import Literal
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)


class Component(StrictModel):
    name: str = Field(min_length=1, max_length=120)
    salt: str | None = Field(default=None, max_length=120)
    strength: Decimal | None = Field(default=None, gt=0, le=1000000, max_digits=16, decimal_places=6)
    unit: Literal["mg", "g", "mcg", "IU", "mmol", "%"] | None = None
    per: Decimal = Field(default=Decimal(1), gt=0, le=1000000)
    basis: Literal["unit", "ml", "g"] = "unit"


class MedicineInput(StrictModel):
    product_id: str | None = Field(default=None, max_length=80)
    name: str = Field(min_length=1, max_length=160)
    ingredients: list[Component] = Field(default_factory=list, max_length=12)
    form: str | None = Field(default=None, max_length=60)
    route: str | None = Field(default=None, max_length=60)
    release: str | None = Field(default=None, max_length=60)
    confirmed: bool = False

    @model_validator(mode="after")
    def unique_components(self):
        names = [c.name.casefold().strip() for c in self.ingredients]
        if len(names) != len(set(names)):
            raise ValueError("List each active ingredient once.")
        return self


class Patient(StrictModel):
    age: int | None = Field(default=None, ge=0, le=120)
    conditions: list[str] = Field(default_factory=list, max_length=30)
    allergies: list[str] = Field(default_factory=list, max_length=30)
    current_medicines: list[str] = Field(default_factory=list, max_length=30)
    pregnancy: Literal["yes", "no", "unknown", "not_applicable"] = "unknown"
    breastfeeding: Literal["yes", "no", "unknown", "not_applicable"] = "unknown"
    conditions_answer: Literal["yes", "no", "unknown"] = "unknown"
    allergies_answer: Literal["yes", "no", "unknown"] = "unknown"
    current_medicines_answer: Literal["yes", "no", "unknown"] = "unknown"

    @field_validator("conditions", "allergies", "current_medicines")
    @classmethod
    def bounded_strings(cls, values):
        if any(not v.strip() or len(v) > 160 for v in values):
            raise ValueError("Each entry must contain 1–160 characters.")
        return [v.strip() for v in values]


class ComparisonRequest(StrictModel):
    prescribed: MedicineInput
    alternative: MedicineInput
    patient: Patient = Field(default_factory=Patient)


class SafetyRequest(StrictModel):
    medicines: list[MedicineInput] = Field(min_length=1, max_length=2)
    patient: Patient = Field(default_factory=Patient)


class Evidence(BaseModel):
    id: str
    name: str
    url: str
    retrieved_at: date
    updated_at: date | None = None
    scope: str
    synthetic: bool
    stale: bool


class Check(BaseModel):
    dimension: str
    prescribed: str
    alternative: str
    status: Literal["match", "difference", "unknown"]
    explanation: str
    evidence: list[Evidence] = Field(default_factory=list)


class Finding(BaseModel):
    message_key: str = "professional_review"
    category: str
    affected: str
    explanation: str
    severity: str
    patient_factor: str
    next_step: str
    evidence: list[Evidence] = Field(default_factory=list)
    uncertainty: str


class SafetyReport(BaseModel):
    status: Literal["INCOMPLETE"] = "INCOMPLETE"
    findings: list[Finding]
    unresolved: list[str]
    unassessed_medicines: list[str] = Field(default_factory=list)


class ComparisonReport(BaseModel):
    id: str
    created_at: datetime
    status: Literal["VERIFIED_CRITERIA_MATCH", "IMPORTANT_DIFFERENCE_FOUND", "UNABLE_TO_VERIFY"]
    demo: bool
    prescribed: MedicineInput
    alternative: MedicineInput
    checks: list[Check]
    safety: SafetyReport
    summary: str
    limitations: list[str]
    sources: list[Evidence]


class ProductView(MedicineInput):
    synthetic: bool
    manufacturer: str | None
    identifier: str | None
    evidence: Evidence


class SearchResponse(BaseModel):
    items: list[ProductView]
    total: int
    page: int
    page_size: int
    mode: str


class Identification(BaseModel):
    status: Literal["review_required", "manual_required"]
    text: str
    confidence: float
    candidates: list[ProductView]
    extracted: MedicineInput | None = None
    message: str
