import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { vi, describe, it, expect } from "vitest";
import Workspace, { formSchema, defaultValues } from "./Workspace";
import Results from "./Results";
import { MemoryRouter } from "react-router-dom";

function renderWorkspace() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: {
            queries: { retry: false },
            mutations: { retry: false },
          },
        })
      }
    >
      <Workspace initial={null} onReport={vi.fn()} demoMode />
    </QueryClientProvider>,
  );
}
describe("comparison form", () => {
  it("requires medicine details and confirmation", async () => {
    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: /^Compare medicines/ }));
    expect(
      await screen.findByText(/Please review the highlighted/),
    ).toBeInTheDocument();
    expect(screen.getAllByText(/Confirm these details before/)).toHaveLength(2);
  });
  it("supports manual and combination entry", () => {
    renderWorkspace();
    const names = screen.getAllByLabelText("Brand / product name");
    fireEvent.change(names[0], { target: { value: "Entered medicine" } });
    expect(names[0]).toHaveValue("Entered medicine");
    fireEvent.click(
      screen.getAllByRole("button", { name: "Add ingredient" })[0],
    );
    expect(screen.getAllByLabelText("Ingredient name")).toHaveLength(3);
  });
  it("rejects unsafe file types before extraction", () => {
    renderWorkspace();
    fireEvent.change(screen.getByLabelText("Upload prescribed medicine"), {
      target: {
        files: [new File(["<svg/>"], "x.svg", { type: "image/svg+xml" })],
      },
    });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Choose a PNG, JPEG or WebP",
    );
  });
  it("shows a recoverable catalogue loading error", async () => {
    vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("offline"));
    renderWorkspace();
    fireEvent.click(screen.getByRole("button", { name: /Try a demo/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Demo catalogue could not be loaded",
    );
  });
  it("marks changed label details unconfirmed", async () => {
    renderWorkspace();
    const confirm = screen.getAllByRole("checkbox")[0];
    fireEvent.click(confirm);
    expect(confirm).toBeChecked();
    fireEvent.change(screen.getAllByLabelText("Brand / product name")[0], {
      target: { value: "Changed" },
    });
    await waitFor(() => expect(confirm).not.toBeChecked());
  });
  it("validates ages and strength formats", () => {
    const data = structuredClone(defaultValues);
    for (const m of [data.prescribed, data.alternative]) {
      m.name = "x";
      m.confirmed = true;
      m.ingredients[0].name = "x";
      m.ingredients[0].strength = "500";
    }
    expect(formSchema.safeParse(data).success).toBe(true);
    data.age = "121";
    expect(formSchema.safeParse(data).success).toBe(false);
    data.age = "25";
    data.alternative.ingredients[0].strength = "NaN";
    expect(formSchema.safeParse(data).success).toBe(false);
  });
});
it("explains absent reports without inventing history", () => {
  render(
    <MemoryRouter>
      <Results report={null} />
    </MemoryRouter>,
  );
  expect(screen.getByText("No report in this session.")).toBeInTheDocument();
});
