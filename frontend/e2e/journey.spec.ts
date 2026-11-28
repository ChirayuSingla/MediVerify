import { test, expect, type Page } from "@playwright/test";

async function choose(page: Page, name: string, catalogue = false) {
  await page.getByLabel("Medicine name", { exact: true }).fill(name);
  if (catalogue) {
    await page
      .getByRole("button", { name: "Find medicine", exact: true })
      .click();
    await page
      .getByRole("button", { name: new RegExp(name + ".*Manufacturer") })
      .click();
  } else
    await page
      .getByRole("button", {
        name: `Continue with this name: ${name}`,
        exact: true,
      })
      .click();
  await expect(
    page.getByLabel("I checked this name against my medicine or prescription."),
  ).not.toBeChecked();
  await page
    .getByLabel("I checked this name against my medicine or prescription.")
    .check();
  await page.getByRole("button", { name: "Next", exact: true }).click();
}

test("catalogue comparison reaches real backend and detects strength difference", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Let’s check your medicine, together." }),
  ).toBeVisible();
  await page.screenshot({
    path: `../artifacts/${info.project.name}-redesign-home.png`,
    fullPage: true,
  });
  await page.getByRole("button", { name: /Check my medicine/ }).click();
  await choose(page, "Demo Para A 500", true);
  await page.getByLabel("Yes", { exact: true }).check();
  await choose(page, "Demo Para 650", true);
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Important difference", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: `../artifacts/${info.project.name}-redesign-results.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "No comparison yet. Start with your medicine.",
    }),
  ).toBeVisible();
});

test("name-only journey in Hindi and Tamil retains entries at largest text size", async ({
  page,
}, info) => {
  await page.goto("/compare");
  await page
    .getByLabel("Medicine name", { exact: true })
    .fill("Unknown Brand 500");
  await page
    .getByRole("button", {
      name: "Continue with this name: Unknown Brand 500",
      exact: true,
    })
    .click();
  await page
    .getByLabel("I checked this name against my medicine or prescription.")
    .check();
  await page.getByLabel("Language", { exact: true }).selectOption("hi");
  await expect(
    page.getByRole("heading", { name: "Unknown Brand 500", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "अक्षरों का आकार 26", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "आगे", exact: true }),
  ).toBeEnabled();
  await page.screenshot({
    path: `../artifacts/${info.project.name}-hindi-large.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("भाषा", { exact: true }).selectOption("ta");
  await expect(
    page.getByRole("button", { name: "அடுத்து", exact: true }),
  ).toBeEnabled();
  await page.screenshot({
    path: `../artifacts/${info.project.name}-tamil-large.png`,
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByLabel("மொழி", { exact: true }).selectOption("en");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Yes", { exact: true }).check();
  await choose(page, "Another unknown");
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Could not verify", exact: true }),
  ).toBeVisible();
  expect(await page.evaluate(() => Object.keys(localStorage))).toEqual([
    "mediverify-language",
  ]);
});

test("uncertain transcription requires review; outage preserves entries", async ({
  page,
}) => {
  await page.route("**/api/v1/documents/recognize", (route) =>
    route.fulfill({
      json: {
        kind: "prescription",
        provider: "local",
        handwriting_supported: false,
        pages: 2,
        status: "review_required",
        warnings: [
          "printed_only",
          "unclear_reading",
          "instructions_as_written",
        ],
        medicines: [
          {
            page: 1,
            name: { value: "UnclearDrug", confidence: 0.3 },
            original_line: "Tab UnclearDrug 20 mg",
            strength: { value: "20 mg", confidence: 0.3 },
            frequency: null,
            duration: null,
            food: null,
            dose: null,
            candidates: [],
            confirmed: false,
          },
          {
            page: 2,
            name: { value: "OtherDrug", confidence: 0.8 },
            original_line: "OtherDrug 10 mg",
            strength: null,
            frequency: null,
            duration: null,
            food: null,
            dose: null,
            candidates: [],
            confirmed: false,
          },
        ],
      },
    }),
  );
  await page.goto("/compare?prescription=1");
  await page.getByLabel("Choose photos or PDF", { exact: true }).setInputFiles({
    name: "page.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD00AAAAASUVORK5CYII=",
      "base64",
    ),
  });
  await page
    .getByRole("button", { name: "Read these pages", exact: true })
    .click();
  await expect(
    page.getByText("Uncertain reading — check with a pharmacist", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Use this medicine name", exact: true }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "Use this medicine name", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", {
      name: "Continue with this name: UnclearDrug",
      exact: true,
    })
    .click();
  await expect(
    page.getByLabel("I checked this name against my medicine or prescription."),
  ).not.toBeChecked();
  await page
    .getByLabel("I checked this name against my medicine or prescription.")
    .check();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByLabel("Yes", { exact: true }).check();
  await choose(page, "Replacement");
  await page.route("**/api/v1/comparisons", (route) =>
    route.fulfill({ status: 503, json: { detail: "unavailable" } }),
  );
  await page
    .getByRole("button", { name: "Show my comparison", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Your entries are still here",
  );
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Replacement", exact: true }),
  ).toBeVisible();
});

test("release difference is preserved by the comparison engine", async ({
  page,
}) => {
  await page.goto("/compare");
  await choose(page, "Demo Para A 500", true);
  await page.getByLabel("Yes", { exact: true }).check();
  await choose(page, "Demo Para Extended 500", true);
  await page.getByRole("button", { name: "Skip for now", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Important difference", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .locator(".check-row.difference")
      .filter({ hasText: "How it releases" }),
  ).toBeVisible();
});

test("manual labels and optional health information retain sourced findings", async ({
  page,
}) => {
  await page.goto("/compare");
  for (const name of ["Original ibuprofen", "Replacement ibuprofen"]) {
    if (name.startsWith("Replacement"))
      await page.getByLabel("Yes", { exact: true }).check();
    await page.getByLabel("Medicine name", { exact: true }).fill(name);
    await page
      .getByRole("button", {
        name: `Continue with this name: ${name}`,
        exact: true,
      })
      .click();
    await page.getByText("Label details (optional)", { exact: true }).click();
    await page
      .getByRole("button", { name: "Add ingredient", exact: true })
      .click();
    await page
      .getByLabel("Active ingredient", { exact: true })
      .fill("ibuprofen");
    await page.getByLabel("Salt", { exact: true }).fill("base");
    await page.getByLabel("Strength", { exact: true }).fill("400");
    await page.getByLabel("Unit", { exact: true }).selectOption("mg");
    await page
      .getByLabel("Medicine form", { exact: true })
      .selectOption("tablet");
    await page
      .getByLabel("How it is taken", { exact: true })
      .selectOption("oral");
    await page
      .getByLabel("How it releases", { exact: true })
      .selectOption("immediate");
    await page
      .getByLabel("I checked this name against my medicine or prescription.")
      .check();
    await page.getByRole("button", { name: "Next", exact: true }).click();
  }
  await page
    .getByRole("group", {
      name: "Are you taking any other medicines?",
      exact: true,
    })
    .getByLabel("Yes", { exact: true })
    .check();
  for (const name of ["warfarin 5 mg", "UnknownCurrentBrand"]) {
    await page.getByLabel("Medicine name", { exact: true }).fill(name);
    await page
      .getByRole("button", {
        name: `Continue with this name: ${name}`,
        exact: true,
      })
      .click();
    await page
      .getByLabel("I checked this name against my medicine or prescription.")
      .check();
    await page
      .getByRole("button", { name: "Add to my medicine list", exact: true })
      .click();
  }
  await page.getByLabel("Age (optional)", { exact: true }).fill("68");
  await page
    .getByRole("button", { name: "Show my comparison", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Could not verify", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByText(
      "ibuprofen with warfarin may increase bleeding in the stomach or intestines. Ask your prescriber or pharmacist to review this combination.",
      { exact: true },
    ),
  ).toBeVisible();
  await expect(
    page.getByText(
      /We could not identify this other medicine.*UnknownCurrentBrand/,
    ),
  ).toBeVisible();
  await page.getByLabel("Language", { exact: true }).selectOption("hi");
  await expect(page.getByText(/ibuprofen और warfarin साथ लेने/)).toBeVisible();
});

test("photo editing is reversible and page removal clears readings", async ({
  page,
}) => {
  await page.goto("/compare");
  const png = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 120;
    canvas.height = 60;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 120, 60);
    ctx.fillStyle = "black";
    ctx.fillText("TEST", 10, 30);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  await page.getByLabel("Choose photos or PDF", { exact: true }).setInputFiles({
    name: "test.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  const preview = page.locator(".page-preview img");
  await page.getByRole("button", { name: "Rotate photo", exact: true }).click();
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(60);
  await page
    .locator("summary")
    .filter({ hasText: /^Crop photo$/ })
    .click();
  await page.getByRole("slider").fill("10");
  await page.getByRole("button", { name: "Crop photo", exact: true }).click();
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(48);
  await page
    .getByRole("button", { name: "Restore original photo", exact: true })
    .click();
  await expect
    .poll(() => preview.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBe(120);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(preview).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Read these pages", exact: true }),
  ).toHaveCount(0);
});

test("all six interface languages render without overflowing on mobile", async ({
  page,
}) => {
  await page.goto("/");
  for (const code of ["hi", "ta", "te", "kn", "ml", "en"]) {
    await page.locator(".preferences select").selectOption(code);
    await expect(page.locator("html")).toHaveAttribute("lang", code);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
  }
});
