import {
  fireEvent,
  render,
  screen,
  waitFor,
  cleanup,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import PatientApp from "./PatientApp";
import i18n, { resources, languages } from "./i18n";
import Speech from "./Speech";

function mount() {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <MemoryRouter initialEntries={["/compare"]}>
        <PatientApp />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
const json = (data: unknown) =>
  Promise.resolve(new Response(JSON.stringify(data), { status: 200 }));
beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url.includes("config")
        ? json({ demo_mode: true, cloud_ocr_available: false })
        : json({ candidates: [] }),
    ),
  );
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
function nameOnly(name: string) {
  fireEvent.change(screen.getByLabelText("Medicine name"), {
    target: { value: name },
  });
  fireEvent.click(
    screen.getByRole("button", {
      name: new RegExp("Continue with this name: " + name),
    }),
  );
  fireEvent.click(
    screen.getByLabelText(
      "I checked this name against my medicine or prescription.",
    ),
  );
}

describe("patient-first comparison", () => {
  it("starts without technical fields and allows name-only progress", () => {
    mount();
    expect(
      screen.queryByLabelText("Active ingredient"),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    nameOnly("Unknown medicine");
    expect(screen.getByRole("button", { name: "Next" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(
      screen.getByText(
        "Did your pharmacist give you another medicine instead?",
      ),
    ).toBeVisible();
  });
  it("language changes preserve name and confirmation state", async () => {
    mount();
    nameOnly("Brand 500 mg");
    fireEvent.change(screen.getByLabelText("Language"), {
      target: { value: "hi" },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "आगे" })).toBeEnabled(),
    );
    expect(screen.getByRole("heading", { name: "Brand 500 mg" })).toBeVisible();
    fireEvent.change(screen.getByLabelText("भाषा"), {
      target: { value: "ta" },
    });
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "அடுத்து" })).toBeEnabled(),
    );
    expect(screen.getByRole("heading", { name: "Brand 500 mg" })).toBeVisible();
    expect(localStorage.getItem("mediverify-language")).toBe("ta");
    expect(Object.keys(localStorage)).toEqual(["mediverify-language"]);
  });
  it("skipped health fields remain unknown and a failure preserves entries", async () => {
    mount();
    nameOnly("Original");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    fireEvent.click(screen.getByLabelText("Yes"));
    nameOnly("Replacement");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    vi.mocked(fetch).mockImplementation((url) =>
      String(url).includes("comparisons")
        ? Promise.resolve(new Response("{}", { status: 503 }))
        : json({}),
    );
    fireEvent.click(screen.getByRole("button", { name: "Skip for now" }));
    await waitFor(() =>
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Your entries are still here",
      ),
    );
    const call = vi
      .mocked(fetch)
      .mock.calls.find(([url]) => String(url).includes("comparisons"))!;
    const payload = JSON.parse(call[1]!.body as string);
    expect(payload.prescribed.ingredients).toEqual([]);
    expect(payload.patient.current_medicines_answer).toBe("unknown");
    expect(payload.patient.allergies_answer).toBe("unknown");
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(screen.getByRole("heading", { name: "Replacement" })).toBeVisible();
  });
  it("resets confirmation whenever optional details change", () => {
    mount();
    nameOnly("Original");
    fireEvent.click(screen.getByText("Label details (optional)"));
    fireEvent.change(screen.getByLabelText("Medicine name"), {
      target: { value: "Changed" },
    });
    expect(
      screen.getByLabelText(
        "I checked this name against my medicine or prescription.",
      ),
    ).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
  });
  it("rejects unsupported uploads before making a request", () => {
    mount();
    fireEvent.change(screen.getByLabelText("Choose photos or PDF"), {
      target: {
        files: [new File(["bad"], "bad.svg", { type: "image/svg+xml" })],
      },
    });
    expect(screen.getByRole("alert")).toHaveTextContent("4 supported files");
    expect(
      vi
        .mocked(fetch)
        .mock.calls.some(([url]) => String(url).includes("recognize")),
    ).toBe(false);
  });
});

describe("translation contracts and voice privacy", () => {
  it("has all keys and unchanged interpolation parameters in all six languages", () => {
    const english = resources.en.translation;
    for (const code of Object.keys(languages)) {
      expect(Object.keys(resources[code].translation)).toEqual(
        Object.keys(english),
      );
      for (const [key, value] of Object.entries(english)) {
        expect(resources[code].translation[key]).toBeTruthy();
        expect(resources[code].translation[key].match(/{{\w+}}/g)).toEqual(
          value.match(/{{\w+}}/g),
        );
      }
    }
  });
  it("does not send text to a remote voice or fall back to another language", () => {
    const speak = vi.fn(),
      cancel = vi.fn();
    vi.stubGlobal("speechSynthesis", {
      getVoices: () => [{ lang: "en-US", localService: false }],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      speak,
      cancel,
    });
    render(<Speech text="Private medicine" />);
    expect(
      screen.queryByRole("button", { name: "Listen" }),
    ).not.toBeInTheDocument();
    expect(screen.getByText(/on-device voice is not available/)).toBeVisible();
    expect(speak).not.toHaveBeenCalled();
  });
  it("supports replay, pause, resume and stop with an available local voice", () => {
    const voice = { lang: "en-IN", localService: true };
    const synth = {
      getVoices: () => [voice],
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      speak: vi.fn(),
      cancel: vi.fn(),
      pause: vi.fn(),
      resume: vi.fn(),
    };
    vi.stubGlobal("speechSynthesis", synth);
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        text: string;
        constructor(text: string) {
          this.text = text;
        }
      },
    );
    render(<Speech text="Medicine 500 mg" />);
    fireEvent.click(screen.getByRole("button", { name: "Listen" }));
    expect(synth.speak.mock.calls[0][0].voice).toBe(voice);
    expect(synth.speak.mock.calls[0][0].text).toBe("Medicine 500 mg");
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    expect(synth.pause).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Resume" }));
    expect(synth.resume).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Listen" }));
    expect(synth.speak).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByRole("button", { name: "Stop" }));
    expect(
      screen.queryByRole("button", { name: "Pause" }),
    ).not.toBeInTheDocument();
  });
  it("preserves critical numerical thresholds and medicine names across translations", () => {
    for (const code of Object.keys(languages)) {
      expect(
        resources[code].translation["ibu-pregnancy"].match(/\d+/g),
      ).toEqual(["20", "30"]);
      expect(resources[code].translation["ibu-age"]).toContain("65");
      expect(resources[code].translation["ibu-warfarin"]).toContain(
        "ibuprofen",
      );
      expect(resources[code].translation["ibu-warfarin"]).toContain("warfarin");
    }
  });
});
