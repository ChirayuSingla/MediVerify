export type Component = {
  name: string;
  salt: string | null;
  strength: string | number | null;
  unit: string | null;
  per: string | number;
  basis: string;
};
export type Medicine = {
  product_id?: string | null;
  name: string;
  ingredients: Component[];
  form: string | null;
  route: string | null;
  release: string | null;
  confirmed: boolean;
};
export type Evidence = {
  id: string;
  name: string;
  url: string;
  retrieved_at: string;
  updated_at: string | null;
  scope: string;
  synthetic: boolean;
  stale: boolean;
};
export type Product = Medicine & {
  synthetic: boolean;
  manufacturer: string | null;
  identifier: string | null;
  evidence: Evidence;
};
export type Patient = {
  age: number | null;
  conditions: string[];
  allergies: string[];
  current_medicines: string[];
  pregnancy: string;
  breastfeeding: string;
};
export type Finding = {
  message_key?: string;
  category: string;
  affected: string;
  explanation: string;
  severity: string;
  patient_factor: string;
  next_step: string;
  evidence: Evidence[];
  uncertainty: string;
};
export type Report = {
  id: string;
  created_at: string;
  status: string;
  demo: boolean;
  prescribed: Medicine;
  alternative: Medicine;
  checks: {
    dimension: string;
    prescribed: string;
    alternative: string;
    status: string;
    explanation: string;
    evidence: Evidence[];
  }[];
  safety: {
    status: string;
    findings: Finding[];
    unresolved: string[];
    unassessed_medicines?: string[];
  };
  summary: string;
  limitations: string[];
  sources: Evidence[];
};
export type Identification = {
  status: string;
  text: string;
  confidence: number;
  candidates: Product[];
  extracted: Medicine | null;
  message: string;
};
