import { useState } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import {
  ArrowRight,
  LockKeyhole,
  UserRound,
  ShieldCheck,
  LoaderCircle,
  FlaskConical,
} from "lucide-react";
import MedicinePanel, {
  blankMedicine,
  editableMedicine,
} from "./MedicinePanel";
import { api } from "./api";
import type { Medicine, Report } from "./types";

const numberString = z
  .string()
  .refine(
    (v) =>
      v === "" ||
      (Number.isFinite(Number(v)) && Number(v) > 0 && Number(v) <= 1000000),
    "Enter a positive strength",
  );
const componentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  salt: z.string().max(120),
  strength: numberString,
  unit: z.string(),
  per: z.string().refine((v) => Number(v) > 0 && Number.isFinite(Number(v))),
  basis: z.string(),
});
const medicineSchema = z.object({
  product_id: z.string().nullable().optional(),
  name: z.string().trim().min(1).max(160),
  ingredients: z.array(componentSchema).min(1).max(12),
  form: z.string(),
  route: z.string(),
  release: z.string(),
  confirmed: z
    .boolean()
    .refine(Boolean, "Review and confirm the medicine details"),
});
export const formSchema = z.object({
  prescribed: medicineSchema,
  alternative: medicineSchema,
  age: z
    .string()
    .refine(
      (v) => v === "" || (/^\d+$/.test(v) && Number(v) <= 120),
      "Enter an age from 0 to 120",
    ),
  conditions: z.string().max(4000),
  allergies: z.string().max(4000),
  current_medicines: z.string().max(4000),
  pregnancy: z.string(),
  breastfeeding: z.string(),
});
export type FormValues = z.infer<typeof formSchema>;
export const defaultValues: FormValues = {
  prescribed: blankMedicine(),
  alternative: blankMedicine(),
  age: "",
  conditions: "",
  allergies: "",
  current_medicines: "",
  pregnancy: "unknown",
  breastfeeding: "unknown",
};
const list = (value: string) =>
  value
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
function payloadMedicine(m: FormValues["prescribed"]): Medicine {
  return {
    ...m,
    form: m.form || null,
    route: m.route || null,
    release: m.release || null,
    ingredients: m.ingredients.map((c) => ({
      ...c,
      salt: c.salt || null,
      strength: c.strength || null,
      unit: c.unit || null,
    })),
  };
}

export default function Workspace({
  onReport,
  initial,
  demoMode,
}: {
  onReport: (report: Report) => void;
  initial: Report | null;
  demoMode: boolean;
}) {
  const methods = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: initial
      ? {
          ...defaultValues,
          prescribed: editableMedicine(initial.prescribed),
          alternative: editableMedicine(initial.alternative),
        }
      : defaultValues,
  });
  const [demoError, setDemoError] = useState("");
  const [demoLoading, setDemoLoading] = useState(false);
  const mutation = useMutation({
    mutationFn: (data: FormValues) =>
      api<Report>("/api/v1/comparisons", {
        method: "POST",
        body: JSON.stringify({
          prescribed: payloadMedicine(data.prescribed),
          alternative: payloadMedicine(data.alternative),
          patient: {
            age: data.age === "" ? null : Number(data.age),
            conditions: list(data.conditions),
            allergies: list(data.allergies),
            current_medicines: list(data.current_medicines),
            pregnancy: data.pregnancy,
            breastfeeding: data.breastfeeding,
          },
        }),
      }),
    onSuccess: onReport,
  });
  async function loadDemo() {
    setDemoLoading(true);
    setDemoError("");
    try {
      const [a, b] = await Promise.all([
        api<Medicine>("/api/v1/medicines/demo-para-500-a"),
        api<Medicine>("/api/v1/medicines/demo-para-650"),
      ]);
      methods.setValue("prescribed", editableMedicine(a));
      methods.setValue("alternative", editableMedicine(b));
    } catch {
      setDemoError(
        "Demo catalogue could not be loaded. Check the backend connection or enter medicines manually.",
      );
    } finally {
      setDemoLoading(false);
    }
  }
  return (
    <main className="container workspace">
      <div className="page-top">
        <div>
          <div className="eyebrow teal">MEDICINE COMPARISON</div>
          <h1>A little clarity before you switch.</h1>
          <p>
            Start with the labels. We’ll help you understand what matches, what
            differs, and what needs a professional review.
          </p>
        </div>
        {demoMode && (
          <button
            className="button secondary"
            type="button"
            disabled={demoLoading}
            onClick={loadDemo}
          >
            <FlaskConical size={16} />
            {demoLoading ? "Loading…" : "Try a demo comparison"}
          </button>
        )}
      </div>
      <div className="stepper" aria-label="Comparison process">
        <span className="active">
          <b>1</b> Add & verify medicines
        </span>
        <i />
        <span>
          <b>2</b> Add health context
        </span>
        <i />
        <span>
          <b>3</b> Review the findings
        </span>
      </div>
      {demoError && (
        <p role="alert" className="error">
          {demoError}
        </p>
      )}
      <FormProvider {...methods}>
        <form
          onSubmit={methods.handleSubmit((data) => mutation.mutate(data))}
          noValidate
        >
          <div className="medicine-grid">
            <MedicinePanel side="prescribed" />
            <MedicinePanel side="alternative" />
          </div>
          <section className="card patient-card">
            <div className="panel-heading">
              <span className="number-icon">
                <UserRound size={21} />
              </span>
              <div>
                <span className="eyebrow">03 · PERSONAL CONTEXT</span>
                <h2>Your health matters, too.</h2>
              </div>
              <span className="badge subtle">OPTIONAL</span>
            </div>
            <p className="section-intro">
              Matching medicine details doesn’t establish suitability for you.
              Add relevant information for a limited safety check. Missing
              information stays marked as unassessed.
            </p>
            <div className="field-grid profile">
              <label className="field">
                Age
                <input
                  {...methods.register("age")}
                  inputMode="numeric"
                  placeholder="Years"
                />
                {methods.formState.errors.age && (
                  <span className="error">Enter an age from 0 to 120.</span>
                )}
              </label>
              <label className="field">
                Pregnancy
                <select {...methods.register("pregnancy")}>
                  <option value="unknown">Prefer not to say / unknown</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                  <option value="not_applicable">Not applicable</option>
                </select>
              </label>
              <label className="field">
                Breastfeeding
                <select {...methods.register("breastfeeding")}>
                  <option value="unknown">Prefer not to say / unknown</option>
                  <option value="yes">Yes</option>
                  <option value="no">No</option>
                  <option value="not_applicable">Not applicable</option>
                </select>
              </label>
            </div>
            <div className="field-grid three">
              <label className="field">
                Relevant conditions
                <textarea
                  {...methods.register("conditions")}
                  placeholder="e.g. kidney disease"
                />
                <small>Separate entries with commas.</small>
              </label>
              <label className="field">
                Allergies or previous reactions
                <textarea
                  {...methods.register("allergies")}
                  placeholder="e.g. ibuprofen, aspirin"
                />
                <small>Include the medicine or ingredient involved.</small>
              </label>
              <label className="field">
                Current medicines
                <textarea
                  {...methods.register("current_medicines")}
                  placeholder="e.g. warfarin 5 mg"
                />
                <small>
                  Use ingredient names when known. Unknown brands cannot be
                  reliably checked.
                </small>
              </label>
            </div>
            <div className="privacy-inline">
              <LockKeyhole size={15} />
              <span>
                Your health details are used for this request and are not saved
                to a profile.
              </span>
            </div>
          </section>
          <div className="submit-row">
            <p>
              <ShieldCheck size={20} />
              <span>
                Information to support a conversation.
                <br />
                <strong>
                  Your pharmacist or prescriber makes the clinical decision.
                </strong>
              </span>
            </p>
            <button
              className="button primary"
              disabled={mutation.isPending}
              type="submit"
            >
              {mutation.isPending ? (
                <>
                  <LoaderCircle size={18} className="spin" /> Comparing…
                </>
              ) : (
                <>
                  Compare medicines <ArrowRight size={18} />
                </>
              )}
            </button>
          </div>
          {Object.keys(methods.formState.errors).length > 0 && (
            <p role="alert" className="error">
              Please review the highlighted medicine details and confirm both
              labels.
            </p>
          )}
          {mutation.isError && (
            <div role="alert" className="notice danger">
              {mutation.error.message ||
                "Could not reach the server. Please try again."}{" "}
              Your entries are still available.
            </div>
          )}
        </form>
      </FormProvider>
    </main>
  );
}
