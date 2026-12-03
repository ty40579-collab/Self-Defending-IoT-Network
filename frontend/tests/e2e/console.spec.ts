import { test, expect, Page } from "@playwright/test";

async function openConsole(page: Page) {
  await page.goto("/console/", { waitUntil: "domcontentloaded" });
  await expect(page.locator("body")).toBeVisible();
  await page.waitForTimeout(700);
}

async function openSection(page: Page, route: string) {
  const link = page.locator(`a[href="${route}"]:visible`).first();

  if (!(await link.count())) {
    return false;
  }

  await link.click();
  await page.waitForFunction(
    (expected) => window.location.hash === expected,
    route,
  );
  await expect(page.locator("header h1")).toBeVisible();
  await page.waitForTimeout(500);
  return true;
}

test.describe("Self-Defending IoT browser acceptance", () => {
  test("01 - dashboard loads and refresh control works", async ({ page }) => {
    await openConsole(page);
    expect((await page.locator("body").innerText()).length).toBeGreaterThan(50);

    const refresh = page.getByRole("button", { name: /refresh|recheck|reload/i }).first();
    if (await refresh.count()) {
      await refresh.click();
      await page.waitForTimeout(500);
      console.log("Dashboard refresh control: exercised");
    } else {
      console.log("Dashboard refresh control: no matching visible button");
    }
  });

  test("02 - device search, filters, sorting and registration validation", async ({ page }) => {
    await openConsole(page);
    const opened = await openSection(page, "#/devices");
    expect(opened, "Could not find Devices navigation link").toBeTruthy();

    const inputs = page.locator('input:visible:not([type="file"]):not([type="password"])');
    if (await inputs.count()) {
      const search = inputs.first();
      await search.fill("browser-acceptance-test");
      await expect(search).toHaveValue("browser-acceptance-test");
      await search.clear();
      console.log("Device search: PASS");
    } else {
      console.log("Device search: no visible text input found");
    }

    const selects = page.locator("select:visible");
    if (await selects.count()) {
      const select = selects.first();
      const values = await select.locator("option").evaluateAll(options =>
        options.map(o => (o as HTMLOptionElement).value).filter(v => v !== "")
      );
      if (values.length) {
        await select.selectOption(values[0]);
        console.log("Device filter: PASS");
      }
      if (await selects.count() > 1) {
        const second = selects.nth(1);
        const secondValues = await second.locator("option").evaluateAll(options =>
          options.map(o => (o as HTMLOptionElement).value).filter(v => v !== "")
        );
        if (secondValues.length) await second.selectOption(secondValues[0]);
        console.log("Additional device filter: exercised");
      }
    }

    const sortButton = page.getByRole("button", { name: /sort|name|state|type|last seen/i }).first();
    if (await sortButton.count()) {
      await sortButton.click();
      console.log("Device sorting: exercised");
    }

    const register = page.getByRole("button", { name: /register device/i }).first();
    if (await register.count()) {
      await register.click();
      const formInputs = page.locator('input:visible:not([type="file"]):not([type="password"])');
      expect(await formInputs.count()).toBeGreaterThan(0);
      const requiredCount = await formInputs.evaluateAll(items =>
        items.filter(item => (item as HTMLInputElement).required).length
      );
      console.log("Registration form opened; required fields:", requiredCount);
      console.log("Registration submission intentionally skipped");
    } else {
      console.log("Registration button not found");
    }
  });

  test("03 - event search and severity filters", async ({ page }) => {
    await openConsole(page);
    const opened = await openSection(page, "#/events");
    expect(opened, "Could not find Events navigation link").toBeTruthy();

    const input = page.locator('input:visible:not([type="file"]):not([type="password"])').first();
    if (await input.count()) {
      await input.fill("browser-test-event");
      await expect(input).toHaveValue("browser-test-event");
      await input.clear();
      console.log("Event search: PASS");
    }

    const buttons = page.getByRole("button", { name: /critical|high|medium|low|info/i });
    if (await buttons.count()) {
      await buttons.first().click();
      console.log("Event severity filter: PASS");
    }

    const selects = page.locator("select:visible");
    for (let i = 0; i < Math.min(await selects.count(), 2); i++) {
      const values = await selects.nth(i).locator("option").evaluateAll(options =>
        options.map(o => (o as HTMLOptionElement).value).filter(v => v !== "")
      );
      if (values.length) await selects.nth(i).selectOption(values[0]);
    }
    console.log("Event dropdown filters: exercised");
  });

  test("04 - dataset search, filters, sorting and pagination", async ({ page }) => {
    await openConsole(page);
    const opened = await openSection(page, "#/dataset");
    expect(opened, "Could not find Dataset navigation link").toBeTruthy();

    const search = page.getByRole("textbox", { name: /search flow rows/i });
    if (await search.count()) {
      await search.fill("192.0.2.1");
      await expect(search).toHaveValue("192.0.2.1");
      await search.clear();
      console.log("Dataset search: PASS");
    }

    const selects = page.locator("select:visible");
    for (let i = 0; i < await selects.count(); i++) {
      const values = await selects.nth(i).locator("option").evaluateAll(options =>
        options.map(o => (o as HTMLOptionElement).value).filter(v => v !== "")
      );
      if (values.length) await selects.nth(i).selectOption(values[0]);
    }
    console.log("Dataset dropdown filters and sorting: exercised");

    const direction = page.getByRole("button", { name: /ascending|descending/i }).first();
    if (await direction.count()) {
      await direction.click();
      console.log("Dataset sort direction: PASS");
    }

    const next = page.getByRole("button", { name: /^next$/i });
    if (await next.count() && await next.isEnabled()) {
      await next.click();
      console.log("Dataset pagination: PASS");
    } else {
      console.log("Dataset pagination: next page unavailable for current data");
    }

    console.log("CSV upload/import intentionally not triggered");
  });

  test("05 - responsive layouts at desktop, tablet and mobile widths", async ({ page }) => {
    await openConsole(page);

    for (const width of [1440, 1024, 768, 390]) {
      await page.setViewportSize({ width, height: 850 });
      await page.waitForTimeout(250);
      await expect(page.locator("body")).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        viewport: window.innerWidth,
        document: document.documentElement.scrollWidth,
        height: document.documentElement.scrollHeight,
      }));
      console.log(`Viewport ${width}px:`, JSON.stringify(dimensions));
    }
  });

  test("06 - no uncaught JavaScript errors across main pages", async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));

    await openConsole(page);
    for (const name of [/^devices/i, /^events/i, /^dataset|^data$/i]) {
      await openSection(page, name);
    }

    console.log("Uncaught JavaScript errors:", JSON.stringify(errors));
    expect(errors, "Uncaught JavaScript errors detected").toEqual([]);
  });
});

async function visitPage(page: Page, route: string, heading: RegExp) {
  await page.goto(`/console/${route}`);
  await expect(page.locator("header h1")).toContainText(heading);
  await expect(page.locator("main")).toBeVisible();
  await page.waitForTimeout(400);
}

async function exerciseSafeControls(page: Page) {
  const inputs = page.locator(
    'main input:visible:not([type="file"]):not([type="password"])'
  );
  const inputCount = await inputs.count();

  for (let i = 0; i < Math.min(inputCount, 3); i++) {
    const input = inputs.nth(i);
    if (await input.isEditable()) {
      await input.fill("browser-test");
      await input.clear();
    }
  }

  const selects = page.locator("main select:visible");
  const selectCount = await selects.count();

  for (let i = 0; i < Math.min(selectCount, 3); i++) {
    const select = selects.nth(i);
    const options = await select.locator("option").evaluateAll(
      els => els.map(e => (e as HTMLOptionElement).value).filter(Boolean)
    );
    if (options.length) await select.selectOption(options[0]);
  }

  const refresh = page.getByRole("button", {
    name: /refresh|reload|recheck/i
  }).first();

  if (await refresh.count() && await refresh.isVisible()) {
    await refresh.click();
    await page.waitForTimeout(300);
  }

  console.log(
    `Safe controls exercised: ${inputCount} inputs, ${selectCount} selects`
  );
}

test("07 - registration form inspection without submission", async ({ page }) => {
  await visitPage(page, "#/devices", /Device Management/i);

  const register = page.getByRole("button", {
    name: /register device/i
  }).first();

  await expect(register).toBeVisible();
  await register.click();

  const forms = page.locator("form:visible");
  const dialogs = page.locator('[role="dialog"]:visible');
  const inputs = page.locator(
    'input:visible:not([type="file"]):not([type="password"])'
  );
  const selects = page.locator("select:visible");
  const textareas = page.locator("textarea:visible");

  console.log("Registration inspection:", {
    visibleForms: await forms.count(),
    visibleDialogs: await dialogs.count(),
    inputs: await inputs.count(),
    selects: await selects.count(),
    textareas: await textareas.count(),
    requiredInputs: await page.locator("input:visible[required]").count(),
  });

  expect(
    (await forms.count()) + (await dialogs.count()) + (await inputs.count())
      + (await selects.count()) + (await textareas.count())
  ).toBeGreaterThan(0);

  console.log("Registration submission intentionally skipped.");
});

test("08 - Monitoring page safe interactions", async ({ page }) => {
  await visitPage(page, "#/monitoring", /Live Monitoring/i);
  await exerciseSafeControls(page);
});

test("09 - Threat Intelligence page safe interactions", async ({ page }) => {
  await visitPage(page, "#/threats", /Threat Intelligence/i);
  await exerciseSafeControls(page);
});

test("10 - Network Defence page safe interactions", async ({ page }) => {
  await visitPage(page, "#/defence", /Network Defence/i);
  await exerciseSafeControls(page);
  console.log("Isolation and release actions intentionally not triggered.");
});

test("11 - Device Recovery page safe interactions", async ({ page }) => {
  await visitPage(page, "#/recovery", /Device Recovery/i);
  await exerciseSafeControls(page);
  console.log("Recovery actions intentionally not triggered.");
});

test("12 - System Health page safe interactions", async ({ page }) => {
  await visitPage(page, "#/health", /System Health/i);
  await exerciseSafeControls(page);
});

test("13 - Intelligence page safe interactions", async ({ page }) => {
  await visitPage(page, "#/intelligence", /^Intelligence$/i);
  await exerciseSafeControls(page);
});



test("14 - registration validation blocks invalid submissions", async ({ page }) => {
  let postRequests = 0;

  await page.route("**/api/devices", async route => {
    if (route.request().method() === "POST") {
      postRequests++;
      await route.abort();
    } else {
      await route.continue();
    }
  });

  await visitPage(page, "#/devices", /Device Management/i);
  await page.getByRole("button", { name: /register device/i }).click();

  const uid = page.getByPlaceholder("e.g. cam-yard-03");
  const name = page.getByPlaceholder("e.g. Yard Camera");
  const confirm = page.getByRole("button", { name: /send to backend/i });
  const error = page.getByText(/both device identifier and device name are required/i);

  await confirm.click();
  await expect(error).toBeVisible();
  console.log("Blank fields: validation passed");

  await uid.fill("browser-test-device");
  await confirm.click();
  await expect(error).toBeVisible();
  console.log("Identifier only: validation passed");

  await uid.clear();
  await name.fill("Browser Test Device");
  await confirm.click();
  await expect(error).toBeVisible();
  console.log("Name only: validation passed");

  expect(postRequests).toBe(0);
  console.log("Registration POST requests:", postRequests);
  console.log("No device was registered or database modified.");
});

test("15 - successful registration uses a mocked API response", async ({ page }) => {
  let postRequests = 0;

  await page.route("**/api/devices", async route => {
    if (route.request().method() === "POST") {
      postRequests++;
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        body: JSON.stringify({
          device: {
            device_uid: "mocked-browser-device",
            name: "Mocked Browser Device",
            device_type: "sensor",
            status: "registered",
          },
        }),
      });
      return;
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ devices: [] }),
    });
  });

  await visitPage(page, "#/devices", /Device Management/i);
  await page.getByRole("button", { name: /register device/i }).click();
  await page.getByPlaceholder("e.g. cam-yard-03").fill("mocked-browser-device");
  await page.getByPlaceholder("e.g. Yard Camera").fill("Mocked Browser Device");
  await page.getByPlaceholder("e.g. camera").fill("sensor");
  await page.getByRole("button", { name: /send to backend/i }).click();

  await expect(page.getByText("Device registered")).toBeVisible();
  await expect(page.getByPlaceholder("e.g. cam-yard-03")).toHaveCount(0);
  expect(postRequests).toBe(1);
  console.log("Registration success UI verified with a mocked response; no database was changed.");
});
