import assert from "node:assert/strict";
import { test, before, after } from "node:test";
import { chromium } from "playwright";
import { preview } from "vite";
import { sessionKey } from "../src/data.ts";

let browser, server;
before(async () => {
  server = await preview({
    preview: { host: "127.0.0.1", port: 0 },
    logLevel: "error",
  });
  browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  });
});
after(async () => {
  await browser?.close();
  await server?.close();
});

async function desk(t, { clock = false, login = true } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  if (clock) await page.clock.install();
  await page.goto(server.resolvedUrls.local[0]);
  const button = (name) => page.getByRole("button", { name, exact: true });
  if (login) {
    await button("Sign in").click();
    await button("Start shift").click();
    await button("Approve").waitFor();
  }
  const session = () =>
    page.evaluate((k) => JSON.parse(localStorage.getItem(k)), sessionKey);
  const search = async (id) => {
    await page.keyboard.press("Control+k");
    const input = page.getByRole("dialog").getByRole("textbox");
    await input.fill(id);
    await input.press("Enter");
    await button("Copy " + id).waitFor();
  };
  return { page, button, session, search };
}

test("Sign in keeps the form centered without the workspace branding", async (t) => {
  const { page, button } = await desk(t, { login: false });
  await button("Sign in").waitFor();
  assert.equal(await button("Sign in").locator("svg").count(), 0);
  assert.equal(await page.locator(".entry-brand, .entry-art").count(), 0);
  for (const [width, height] of [
    [1473, 1261], [1280, 720], [1366, 768], [1440, 900],
    [1920, 1080], [1199, 768], [1200, 768],
  ]) {
    await page.setViewportSize({ width, height });
    const form = await page.locator(".entry-form").boundingBox();
    assert.ok(Math.abs(form.x + form.width / 2 - width / 2) < 1);
    assert.ok(Math.abs(form.y + form.height / 2 - height / 2) < 1);
  }
});

test("Shift overview keeps keyboard focus visible at zoomed desktop sizes", async (t) => {
  const { page, button } = await desk(t, { login: false });
  const checkFocus = async (id) => {
    await page.waitForFunction((id) => document.activeElement?.id === id, id);
    const visible = await page.evaluate(() => {
      const field = document.activeElement;
      const row = field.closest(".overview-row").getBoundingClientRect();
      const body = field.closest(".ant-modal-body").getBoundingClientRect();
      return row.top >= body.top && row.bottom <= body.bottom;
    });
    assert.ok(visible, id + " must be fully visible");
  };
  for (const [width, height] of [
    [640, 360], [683, 384], [720, 450], [960, 540],
  ]) {
    await page.setViewportSize({ width, height });
    for (const reducedMotion of ["no-preference", "reduce"]) {
      await page.emulateMedia({ reducedMotion });
      await button("Sign in").press("Enter");
      await checkFocus("review-order");
      await page.keyboard.press("Tab");
      await checkFocus("automatic");
      await page.keyboard.press("Shift+Tab");
      await checkFocus("review-order");
      await page.keyboard.press("Escape");
      await button("Sign in").waitFor();
    }
  }
});

test("Denied clipboard access leaves a selected value for manual copying", async (t) => {
  const { page, button } = await desk(t, { clock: true });
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        async writeText() {
          throw new DOMException("Denied", "NotAllowedError");
        },
      },
    });
  });
  const field = page.getByRole("textbox", { name: "Copy manually" });
  for (const value of ["DEP-001", "DEMO-001"]) {
    if (value === "DEMO-001") await button(value).click();
    const copy = button("Copy " + value);
    if (value === "DEP-001") await copy.press("Enter");
    else await copy.click();
    await field.waitFor();
    await page.clock.fastForward(2000);
    assert.deepEqual(
      await field.evaluate((el) => [
        el === document.activeElement,
        el.readOnly,
        el.value.slice(el.selectionStart, el.selectionEnd),
      ]),
      [true, true, value],
    );
    await page.getByRole("tooltip").getByText(/Ctrl\+C/).waitFor();
    await page.keyboard.press("Escape");
    await field.waitFor({ state: "hidden" });
    assert.ok(await copy.evaluate((el) => el === document.activeElement));
  }
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    navigator.clipboard.writeText = async () => {};
  });
  const copy = button("Copy DEP-001");
  await copy.click();
  await page.getByRole("status").filter({ hasText: "Copied" }).waitFor();
  assert.equal(await copy.innerText(), "DEP-001");
  await page.clock.fastForward(2000);
  assert.equal(await copy.getAttribute("data-copied"), "false");
});

test("Jira edits survive dismissal and request changes until saved or discarded", async (t) => {
  const { page, button, session, search } = await desk(t);
  const editor = page.getByLabel("Issue description");
  await button("Jira").click();
  await editor.fill("Check the amount");
  await page.getByLabel("External ID").click();
  await editor.waitFor({ state: "hidden" });
  await button("Jira").click();
  assert.equal(await editor.inputValue(), "Check the amount");
  await editor.press("Escape");
  await search("DEP-002");
  await button("Jira").click();
  assert.equal(await editor.inputValue(), "");
  await editor.fill("Second request");
  await editor.press("Escape");
  await search("DEP-001");
  await button("Open operator menu").click();
  await page.locator(".ant-drawer").getByRole("button", { name: "Jira" }).click();
  assert.equal(await editor.inputValue(), "Check the amount");
  assert.doesNotMatch(JSON.stringify(await session()), /Check the amount|Second request/);
  await button("Save draft").click();
  await editor.waitFor({ state: "hidden" });
  assert.equal((await session()).tickets["DEP-001"], "Check the amount");
  await button("Jira").click();
  await editor.fill("");
  await editor.press("Escape");
  await button("Jira").click();
  assert.equal(await editor.inputValue(), "");
  await button("Discard edits").click();
  assert.equal(await editor.inputValue(), "Check the amount");
  assert.ok(await button("Save draft").isDisabled());
  await editor.press("Escape");
  await search("DEP-002");
  await button("Jira").click();
  assert.equal(await editor.inputValue(), "Second request");
  await button("Discard edits").click();
  assert.equal(await editor.inputValue(), "");
  await editor.press("Escape");
  await button("Open operator menu").click();
  await button("Sign out").click();
  assert.ok(await button("Sign out").isEnabled());
});

test("Unsaved Jira edits require confirmation and stay private on handoff", async (t) => {
  const { page, button, session } = await desk(t);
  const editor = page.getByLabel("Issue description");
  await button("Jira").click();
  await editor.fill("Unfinished demo issue");
  await editor.press("Escape");
  for (const action of ["Sign out", "End shift"]) {
    await button("Open operator menu").click();
    await button(action).click();
    assert.ok(await button(action).isDisabled());
    await page.getByText("Review unsaved drafts (1)").click();
    await page.getByText("Unfinished demo issue").waitFor();
    await button("Cancel").click();
  }
  await button("Open operator menu").click();
  await button("Hand over shift").click();
  const send = button("Hand over to Operator 02");
  assert.ok(await send.isDisabled());
  await page.getByText(/Discard unsaved Jira edits/).click();
  await send.click();
  await button("Accept as Operator 02").click();
  await button("Jira").click();
  assert.equal(await editor.inputValue(), "");
  assert.doesNotMatch(JSON.stringify(await session()), /Unfinished demo issue/);
});

test("Sign in, configure, pause by signing out, resume and end a shift", async (t) => {
  const { page, button, session } = await desk(t, {
    clock: true,
    login: false,
  });
  await page.setViewportSize({ width: 1280, height: 720 });
  await button("Use dark theme").click();
  await page.getByLabel("Password", { exact: true }).fill("incorrect");
  await button("Sign in").click();
  await page.getByRole("alert").waitFor();
  await button("Choose demo account").click();
  await page.getByRole("menuitem", { name: /Operator 03/ }).click();
  await page.getByLabel("Work email").press("Enter");
  const overview = page.getByRole("dialog", { name: "Shift overview" });
  await overview.waitFor();
  assert.equal(await overview.locator(".overlay-heading svg").count(), 0);
  assert.match(await overview.locator(".ant-modal-body").innerText(), /^Your queue/);
  await page.locator(".fig-screen[inert]").waitFor();
  await overview.getByRole("table", { name: "Team workload" }).waitFor();
  assert.doesNotMatch(await overview.innerText(), /Shift notes|No handoff notes/);
  await page.keyboard.press("Control+k");
  assert.equal(await page.getByRole("dialog").count(), 1);
  assert.ok(await overview.evaluate((el) => el.contains(document.activeElement)));
  await page.clock.fastForward(180000);
  await page.getByRole("combobox", { name: "Review order" }).click();
  await page.getByText("Card payments first", { exact: true }).click();
  await page.getByRole("switch", { name: "Automatic arrivals" }).click();
  assert.equal(await session(), null);
  await button("Start shift").click();
  await button("Copy DEP-002").waitFor();
  const started = await session();
  assert.equal(started.period.operator, "Operator 03");
  assert.equal(started.nextArrival, undefined);
  assert.deepEqual(started.arrivals, []);
  assert.ok(!JSON.stringify(started).includes("review-demo"));
  await page.getByLabel("External ID").fill("SAVED-TEST");
  await button("Open operator menu").click();
  await button("Sign out").click();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  await page.reload();
  await page.clock.fastForward(120000);
  await button("Sign in").click();
  await overview.waitFor();
  assert.equal((await session()).access, "working");
  assert.doesNotMatch(await overview.innerText(), /Operator 03|@desk\.example/);
  await overview.getByRole("button", { name: "Continue" }).waitFor();
  assert.equal(await button("Start shift").count(), 0);
  await page.keyboard.press("Escape");
  await overview.waitFor({ state: "hidden" });
  await button("Copy DEP-002").waitFor();
  assert.equal(await page.getByLabel("External ID").inputValue(), "SAVED-TEST");
  assert.ok((await session()).pausedMs >= 120000);
  await button("Approve").click();
  await button("Copy DEP-004").waitFor();
  await button("Open operator menu").click();
  await button("End shift").click();
  await button("End shift").click();
  await page.getByText("Shift ended · Operator 03").waitFor();
  await page.getByText(/Approved 1 · 850.00 USD/).waitFor();
  await button("Sign out").click();
  await button("Sign in").waitFor();
  assert.equal((await session()).decisions[0].operator, "Operator 03");
  await button("Choose demo account").click();
  await page.getByRole("menuitem", { name: /Operator 01/ }).click();
  await button("Sign in").click();
  await button("Start shift").click();
  await button("Copy DEP-004").waitFor();
  assert.equal((await session()).period.decisionCount, 1);
  await button("Open operator menu").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Decision history" })
    .click();
  await page
    .locator(".decision-entry")
    .getByText(/Operator 03/)
    .waitFor();
});

test("Sign out protects drafts, and a recipient can sign in to accept a saved handoff", async (t) => {
  const { page, button, session } = await desk(t);
  await page.getByRole("textbox", { name: "Comment", exact: true }).click();
  await page.keyboard.type("Keep draft");
  await page.locator(".ProseMirror").getByText("Keep draft").waitFor();
  await button("Open operator menu").click();
  await button("Sign out").click();
  assert.ok(await button("Sign out").isDisabled());
  await page.keyboard.press("Escape");
  await page.locator(".ProseMirror").getByText("Keep draft").waitFor();
  await button("Open operator menu").click();
  await button("Hand over shift").click();
  await page.getByLabel("Shift note (optional)").fill("Compare the receipts");
  await page.getByText(/Discard unsent comments/).click();
  await button("Hand over to Operator 02").click();
  await button("Sign out").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Sign out" })
    .click();
  await button("Sign in").click();
  await page.getByText("Compare the receipts").waitFor();
  await button("Accept as Operator 02").waitFor();
  assert.equal(await button("Recall handoff").count(), 0);
  await button("Accept as Operator 02").click();
  await button("Copy DEP-001").waitFor();
  assert.equal((await session()).handoffs[0].to, "Operator 02");
  await button("Open operator menu").click();
  const header = page.locator(".desk-drawer .ant-drawer-header");
  await header.getByText("Operator 02", { exact: true }).waitFor();
  await header.getByRole("button", { name: "Handoff history" }).click();
  await page.getByRole("dialog").getByText("Compare the receipts").waitFor();
});

test("Shift overview only shows handoff notes when the sender left a note or next step", async (t) => {
  const { page, button } = await desk(t);
  const overview = page.getByRole("dialog", { name: "Shift overview" });
  for (const [from, to, note, step] of [
    ["01", "02", "Compare the receipts", ""],
    ["02", "01", "", "Check the payer"],
    ["01", "02", "", ""],
  ]) {
    await button("Open operator menu").click();
    await button("Hand over shift").click();
    await page.getByLabel("Shift note (optional)").fill(note);
    await page.getByLabel("Next step for DEP-001").fill(step);
    await button("Hand over to Operator " + to).click();
    await button("Accept as Operator " + to).click();
    await button("Open operator menu").click();
    await button("Sign out").click();
    await button("Sign out").click();
    await button("Sign in").click();
    await overview.waitFor();
    const text = await overview.innerText();
    assert.doesNotMatch(text, /Shift notes|No handoff notes|No general note/);
    if (note || step) {
      assert.ok(text.includes("Handoff from Operator " + from));
      assert.ok(text.includes(note || "DEP-001 · " + step));
    } else {
      assert.doesNotMatch(text, /Handoff from/);
    }
    await button("Continue").click();
  }
});

test("Shift handoff survives reload, returns, arrivals, uploaded files and a new operator decision", async (t) => {
  const { page, button, session, search } = await desk(t, { clock: true });
  const dialog = page.getByRole("dialog");
  await page
    .locator(".proof input[type=file]")
    .setInputFiles("public/documents/receipt-002.png");
  await button("Remove file").waitFor();
  await button("Skip").click();
  await dialog.locator(".ant-select").click();
  await page
    .getByRole("option", { name: "Waiting for client response" })
    .click();
  await dialog.locator("input[inputmode=numeric]").fill("1");
  await dialog.locator("textarea").fill("Verify payer.");
  await button("Skip deposit").click();
  await button("Copy DEP-002").waitFor();
  await page.getByLabel("External ID").fill("LOCAL-2");
  await button("Open operator menu").click();
  await button("Hand over shift").click();
  await page.getByLabel("Shift note (optional)").fill("Read the statements");
  await page.getByLabel("Next step for DEP-002").fill("Confirm the reference");
  await button("Hand over to Operator 02").click();
  await button("Accept as Operator 02").waitFor();
  assert.equal(await button("Approve").count(), 0);
  const before = await session();
  assert.equal(before.pendingHandoff.items.at(-1).comment, "Verify payer.");
  assert.equal(
    before.pendingHandoff.items[0].lastAction.title,
    "External ID changed",
  );
  assert.equal(before.pendingHandoff.items[0].lastAction.actor, "Operator 01");
  await page.reload();
  await button("Accept as Operator 02").waitFor();
  await page.clock.fastForward(95000);
  await page.getByText("Returned", { exact: true }).waitFor();
  await page.getByText(/Arrived since handoff.*DEP-005/).waitFor();
  await button("Accept as Operator 02").click();
  await button("Copy DEP-002").waitFor();
  assert.equal(await page.getByLabel("External ID").inputValue(), "LOCAL-2");
  await page
    .locator(".handoff-context")
    .getByText("Confirm the reference")
    .waitFor();
  await button("View handoff").click();
  await dialog.getByText("Read the statements").waitFor();
  await page.keyboard.press("Escape");
  await button("Approve").click();
  await button("Copy DEP-003").waitFor();
  await page.reload();
  await button("Copy DEP-003").waitFor();
  const after = await session();
  assert.equal(after.handoffs.length, 1);
  assert.deepEqual(
    after.decisions.map((d) => d.operator),
    ["Operator 01", "Operator 02"],
  );
  assert.equal(
    after.events.filter(
      (e) => e.id === "DEP-001" && e.title === "Returned to queue",
    ).length,
    1,
  );
  await search("DEP-001");
  await button("Remove file").waitFor();
});

test("Shift handoff protects drafts, allows cancelling and recalling before acceptance", async (t) => {
  const { page, button, session } = await desk(t);
  await page.getByRole("textbox", { name: "Comment", exact: true }).click();
  await page.keyboard.type("Keep draft");
  await page.locator(".ProseMirror").getByText("Keep draft").waitFor();
  const open = async () => {
    await button("Open operator menu").click();
    await button("Hand over shift").click();
  };
  await open();
  assert.ok(await button("Hand over to Operator 02").isDisabled());
  await button("Cancel").click();
  await page.locator(".ProseMirror").getByText("Keep draft").waitFor();
  await open();
  await page.getByRole("dialog").locator(".ant-select").click();
  await page.getByRole("option", { name: "Operator 03" }).click();
  await page.getByText(/Discard unsent comments/).click();
  await button("Hand over to Operator 03").click();
  await button("Recall handoff").click();
  await button("Copy DEP-001").waitFor();
  const s = await session();
  assert.equal(s.pendingHandoff, undefined);
  assert.equal(
    s.events.find((e) => e.title === "Handoff recalled").actor,
    "Operator 01",
  );
  assert.ok(!JSON.stringify(s).includes("Keep draft"));
});

test("A skipped-only handoff keeps the note when the last request returns during preparation", async (t) => {
  const { page, button, session } = await desk(t, { clock: true });
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.decisions = saved.queue.slice(1).map((id) => ({
      id,
      outcome: "Approved",
      at: new Date().toISOString(),
    }));
    saved.queue = ["DEP-001"];
    delete saved.nextArrival;
    localStorage.setItem(key, JSON.stringify(saved));
  }, sessionKey);
  await page.reload();
  await button("Skip").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator(".ant-select").click();
  await page.getByRole("option", { name: "Technical issue" }).click();
  await dialog.locator("input[inputmode=numeric]").fill("1");
  await button("Skip deposit").click();
  await button("Hand over shift").click();
  await dialog.getByText(/0 active · 1 skipped/).waitFor();
  const step = page.getByLabel("Next step for DEP-001");
  await step.fill("Check the corrected amount");
  await page.clock.fastForward(61000);
  await dialog.getByText(/1 active · 0 skipped/).waitFor();
  assert.equal(await step.inputValue(), "Check the corrected amount");
  await button("Hand over to Operator 02").click();
  await button("Accept as Operator 02").click();
  await button("Copy DEP-001").waitFor();
  const s = await session();
  assert.deepEqual(s.queue, ["DEP-001"]);
  assert.equal(s.handoffs[0].items[0].lastAction.title, "Returned to queue");
});

test("Client ID fits its popover and its copy action stays accessible", async (t) => {
  const { page, button, search } = await desk(t);
  await page.setViewportSize({ width: 2259, height: 1201 });
  await search("DEP-004");
  await button("DEMO-004").click();
  await button("Copy DEMO-004").waitFor();
  const popup = page.locator(".details-popover");
  assert.ok(
    await popup.evaluate(
      (el) =>
        el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth,
    ),
  );
  await page.keyboard.press("Escape");
  await popup.waitFor({ state: "hidden" });
});

test("Correcting an incoming amount preserves the request, receipt and approved value", async (t) => {
  const { page, button, session, search } = await desk(t);
  await page.locator(".live-trigger").click();
  await button("Receive next").click();
  await page.keyboard.press("Escape");
  await search("DEP-005");
  const amount = page.getByLabel("Amount in USD");
  assert.equal(await amount.inputValue(), "700.00");
  await page.getByText("40.00 USD below receipt").waitFor();
  await button("Approve").click();
  await page
    .getByRole("alert")
    .getByText(/40.00 USD below receipt/)
    .waitFor();
  await button("Cancel").click();
  await button("Use receipt amount · 740.00 USD").click();
  assert.equal(await amount.inputValue(), "740.00");
  await button("Reset amount").click();
  assert.equal(await amount.inputValue(), "700.00");
  await amount.fill("740");
  await amount.press("Enter");
  await page.reload();
  await button("Copy DEP-005").waitFor();
  assert.equal(await amount.inputValue(), "740.00");
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  const { decisions, events } = await session();
  assert.equal(decisions[0].outcome, "Approved");
  assert.equal(decisions[0].snapshot.requestedAmount, 700);
  assert.equal(decisions[0].snapshot.amount, 740);
  assert.ok(
    events.some(
      (e) => e.id === "DEP-005" && e.detail === "700.00 USD → 740.00 USD",
    ),
  );
  await button("Decision history").click();
  const details = page.locator(".decision-details");
  await details.getByText("700.00 USD").waitFor();
  assert.equal(await details.getByText("740.00 USD").count(), 2);
});

test("Correction details are optional, searchable and kept with the reviewed amounts", async (t) => {
  const { page, button, session, search } = await desk(t);
  const dialog = page.getByRole("dialog");
  const comment = "Checked the original payment reference REF-005.";
  await page.locator(".live-trigger").click();
  await button("Receive next").click();
  await page.keyboard.press("Escape");
  await search("DEP-005");
  await button("Use receipt amount · 740.00 USD").click();
  await button("Add correction details").click();
  await dialog.locator("textarea").fill("   ");
  assert.ok(await button("Save details").isDisabled());
  await dialog.locator(".ant-select").click();
  await page.getByRole("option", { name: "Receipt amount mismatch" }).click();
  await dialog.locator("textarea").fill(comment);
  await button("Save details").click();
  await button("Edit correction details").click();
  assert.equal(await dialog.locator("textarea").inputValue(), comment);
  await dialog.locator("textarea").fill("Discard this change");
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.reload();
  await button("Event history").click();
  await page.getByLabel("Search events").fill("original payment reference");
  const row = page.locator(".event-row");
  await row.getByText("Receipt amount mismatch").waitFor();
  await row.getByText("700.00 USD → 740.00 USD").waitFor();
  await row.getByText(comment).waitFor();
  assert.equal((await session()).events.filter((e) => e.correction).length, 1);
  await page.keyboard.press("Escape");
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  await button("Decision history").click();
  await dialog.getByLabel("Search decisions").fill("Receipt amount mismatch");
  await dialog.getByText(comment).waitFor();
  await dialog.getByText("Correction reason").waitFor();
  await dialog.getByText("700.00 USD").waitFor();
  const amounts = dialog.locator(".decision-details").getByText("740.00 USD");
  assert.equal(await amounts.count(), 2);
  await page.keyboard.press("Escape");
  await button("Undo").click();
  await button("Copy DEP-005").waitFor();
  await page.getByLabel("Amount in USD").fill("730");
  await button("Add correction details").click();
  assert.equal(await dialog.locator("textarea").inputValue(), "");
  await dialog.getByText("Previous amount · 740.00 USD").waitFor();
  await dialog.locator("textarea").fill("Second correction");
  await button("Save details").click();
  const reset = button("Reset amount");
  await reset.press("Enter");
  await dialog.getByText(/This clears the current correction details/).waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.ok(await reset.evaluate((el) => el === document.activeElement));
  assert.equal((await session()).edits["DEP-005"].correction.comment, "Second correction");
  await reset.click();
  await dialog.getByText("Reset amount to 700.00 USD?").waitFor();
  await dialog.getByRole("button", { name: "Reset amount" }).click();
  assert.equal(await page.getByLabel("Amount in USD").inputValue(), "700.00");
  await button("Event history").click();
  await page.locator(".event-log").getByText("Second correction").waitFor();
  await page.locator(".event-log").getByText(comment).waitFor();
  assert.equal((await session()).edits["DEP-005"].correction, undefined);
});

test("Live intake preserves the active form and supports manual arrival, loading and event filters", async (t) => {
  const { page, button, session, search } = await desk(t, { clock: true });
  const amount = page.getByLabel("Amount in USD");
  await amount.fill("1330");
  await page.clock.fastForward(91000);
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).queue.length === 5,
    sessionKey,
  );
  assert.equal(await amount.inputValue(), "1330");
  assert.ok(await amount.evaluate((el) => document.activeElement === el));
  await amount.press("Tab");
  await page.getByRole("button", { name: /^Live queue/ }).click();
  await page.getByRole("switch", { name: "Automatic arrivals" }).click();
  await button("Receive next").click();
  await page
    .locator(".queue-line")
    .filter({ hasText: "DEP-006" })
    .getByText("Open request")
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Loading DEP-006" })
    .waitFor();
  assert.ok(await page.locator(".fig-screen").evaluate((el) => el.inert));
  await button("Copy DEP-006").waitFor();
  await page.locator(".proof img[src$='receipt-006.png']").waitFor();
  await button("Approve").click();
  await page.getByText(/Arif Santoso differs/).waitFor();
  await button("Cancel").click();
  await page.reload();
  await button("Copy DEP-006").waitFor();
  await page.clock.fastForward(200000);
  assert.equal((await session()).queue.length, 6);
  await search("DEP-001");
  await button("Event history").click();
  await page.getByLabel("Search events").fill("Amount changed");
  await page
    .locator(".event-log")
    .getByText("2,000.00 USD → 1,330.00 USD")
    .waitFor();
  await button("Clear filters").click();
  await page.getByLabel("Search events").fill("DEP-005");
  assert.equal(await page.locator(".event-row").count(), 1);
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Live queue/ }).click();
  await page.getByRole("switch", { name: "Automatic arrivals" }).click();
  await page.keyboard.press("Escape");
  await page.clock.fastForward(91000);
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).queue.includes("DEP-007"),
    sessionKey,
  );
  assert.equal((await session()).queue[0], "DEP-001");
});

test("The event log keeps cancelled decisions and document changes after Undo and reload", async (t) => {
  const { page, button, session } = await desk(t);
  await page
    .locator(".proof input[type=file]")
    .setInputFiles("public/documents/receipt-002.png");
  await button("Remove file").waitFor();
  await button("Payer check").click();
  await button("Close details").click();
  await button("Decline").click();
  await page.getByRole("dialog").locator(".ant-select").click();
  await page.getByRole("option", { name: "Payer mismatch" }).click();
  await page.getByRole("dialog").locator("textarea").fill("Verify REF-001");
  await button("Decline deposit").click();
  await button("Copy DEP-002").waitFor();
  await page.getByRole("button", { name: /^Live queue/ }).click();
  await button("All events").click();
  await page.locator(".event-row").getByText("View decision").click();
  await button("View reviewed documents").click();
  await page.locator(".document-dialog img[src^=blob]").waitFor();
  for (const selector of [".document-dialog", ".desk-modal", ".live-drawer"]) {
    await page.keyboard.press("Escape");
    await page.locator(selector).waitFor({ state: "hidden" });
  }
  await button("Undo").click();
  await button("Copy DEP-001").waitFor();
  await page.reload();
  await button("Event history").click();
  const log = page.locator(".event-log");
  for (const text of [
    "File uploaded",
    "Payer check opened",
    "Declined",
    "Decision undone",
  ])
    await log.getByText(text, { exact: true }).waitFor();
  assert.equal(await log.getByText("View decision").count(), 0);
  assert.equal((await session()).decisions.length, 0);
});

test("Only one tab can write. Refresh after handoff reads the latest decision", async (t) => {
  const { page, button, session } = await desk(t);
  const reader = await page.context().newPage();
  reader.setDefaultTimeout(5000);
  await reader.goto(page.url());
  const refresh = reader.getByRole("button", { name: "Refresh" });
  await refresh.waitFor();
  assert.equal(await reader.locator(".decision-bar").count(), 0);
  await button("Skip").click();
  await page.getByRole("dialog").locator(".ant-select").click();
  await page.getByRole("option", { name: "Technical issue" }).click();
  await button("Skip deposit").click();
  await refresh.click();
  await reader.getByText("Active 3 · Skipped 1").waitFor();
  await button("Undo").click();
  await button("Copy DEP-001").waitFor();
  await button("Approve").click();
  await button("Approve deposit").click();
  await button("Copy DEP-002").waitFor();
  await refresh.click();
  await reader.getByText("Active 3 · Skipped 0").waitFor();
  const before = await session();
  assert.deepEqual(
    before.decisions.map((d) => d.outcome),
    ["Approved"],
  );
  await page.close();
  await refresh.click();
  await reader.getByRole("button", { name: "Copy DEP-002" }).waitFor();
  assert.deepEqual(
    await reader.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)),
      sessionKey,
    ),
    before,
  );
});

test("History retains document IDs, never substitutes a replacement with the same name", async (t) => {
  const { page, button, session, search } = await desk(t);
  const input = page.locator(".proof input[type=file]");
  await input.setInputFiles("public/documents/receipt-002.png");
  await page.locator(".proof img[src^=blob]").waitFor();
  await page.getByText(/Supporting file · Review manually/).waitFor();
  await button("Balance").click();
  await page.getByText("Original receipt · REF-001").waitFor();
  await page.keyboard.press("Escape");
  await button("Approve").click();
  await page
    .getByRole("alert")
    .getByText("Original receipt · REF-001")
    .waitFor();
  await button("Cancel").click();
  await button("Skip").click();
  await page.getByRole("dialog").locator(".ant-select").click();
  await page.getByRole("option", { name: "Technical issue" }).click();
  await button("Skip deposit").click();
  await button("Copy DEP-002").waitFor();
  await page.reload();
  await button("Decision history").click();
  await button("View reviewed documents").click();
  const viewer = page.locator(".document-dialog");
  await viewer.locator("img[src^=blob]").waitFor();
  assert.equal(
    await viewer.getByRole("button", { name: "Remove file" }).count(),
    0,
  );
  await page.keyboard.press("Escape");
  await viewer.waitFor({ state: "hidden" });
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Skipped/ }).click();
  await button("Return now · DEP-001").click();
  await page.getByRole("dialog").waitFor({ state: "hidden" });
  await search("DEP-001");
  await button("Remove file").click();
  await button("Remove").click();
  await button("Remove file").waitFor({ state: "hidden" });
  await input.setInputFiles("public/documents/receipt-002.png");
  await page.locator(".proof img[src^=blob]").waitFor();
  await button("Decision history").click();
  await button("View reviewed documents").click();
  await viewer.getByText(/File no longer available/).waitFor();
  assert.deepEqual((await session()).queue, [
    "DEP-001",
    "DEP-002",
    "DEP-003",
    "DEP-004",
  ]);
});

test("Write comment opens the hidden composer, keeps drafts and saves theme-aware colors", async (t) => {
  const { page, button } = await desk(t);
  await button("Collapse comments").click();
  async function write() {
    await button("Open operator menu").click();
    await button("Messages").click();
    await button("Write comment").click();
    await page.locator(".ProseMirror:focus").waitFor();
  }
  await write();
  await button("Text color").click();
  await button("Blue").click();
  await page.locator(".ProseMirror:focus").waitFor();
  await page.keyboard.type("Check payer");
  await button("Collapse comments").click();
  await page.setViewportSize({ width: 1280, height: 720 });
  await write();
  await page.locator(".ProseMirror").getByText("Check payer").waitFor();
  await page.keyboard.press("Enter");
  const note = page.locator(".note-body").getByText("Check payer");
  await note.waitFor();
  const color = () => note.evaluate((el) => getComputedStyle(el).color);
  assert.equal(await color(), "rgb(12, 43, 196)");
  await page.keyboard.press("Escape");
  await button("Open operator menu").click();
  await button("Theme").click();
  await page.locator("html[data-theme=dark]").waitFor();
  await page.reload();
  await page.getByRole("button", { name: /^Open comments/ }).click();
  await note.waitFor();
  assert.equal(await color(), "rgb(146, 186, 255)");
});

test("Shift actions stay together at the bottom of the operator menu", async (t) => {
  const { page, button } = await desk(t);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 1280, height: 720 });
  await button("Open operator menu").click();
  const group = page.getByRole("group", { name: "Shift actions" });
  await group.waitFor();
  const menu = page.locator(".desk-drawer");
  assert.equal(await menu.locator(".overlay-heading").innerText(), "Operator 01");
  assert.equal(await menu.getByText("Operator 01", { exact: true }).count(), 1);
  const row = await group.boundingBox();
  assert.ok(row.y + row.height <= 720 && row.y + row.height >= 696);
  await button("Reorder queue").focus();
  for (const name of ["Hand over shift", "End shift", "Sign out"]) {
    await page.keyboard.press("Tab");
    const action = group.getByRole("button", { name, exact: true });
    assert.ok(await action.evaluate((el) => el.matches(":focus-visible")));
    const box = await action.boundingBox();
    assert.equal(box.y + box.height, row.y + row.height);
  }
});

test("Reordering keeps the queue size and a meal break pauses work, not pending time", async (t) => {
  const { page, button, session } = await desk(t, { clock: true });
  await button("Open operator menu").click();
  await button("Reorder queue").click();
  await page.locator(".queue-item").filter({ hasText: "DEP-003" }).click();
  await page.locator(".queue-item").filter({ hasText: "DEP-001" }).click();
  await button("Move to front (2)").click();
  await button("Copy DEP-003").waitFor();
  assert.deepEqual((await session()).queue, [
    "DEP-003",
    "DEP-001",
    "DEP-002",
    "DEP-004",
  ]);
  await button("Open operator menu").click();
  await button("Research").click();
  await button("Meal / break").click();
  await button("Resume work").waitFor();
  const paused = await page
    .getByRole("dialog")
    .getByLabel("Work time")
    .innerText();
  await page.clock.fastForward(61000);
  assert.equal(
    await page.getByRole("dialog").getByLabel("Work time").innerText(),
    paused,
  );
  await button("Resume work").click();
  const state = await session();
  assert.equal(state.activity, "Research");
  assert.ok(state.pausedMs >= 61000);
  await page.getByText(/Pending 00:05:/).waitFor();
});

test("Legacy notes, settings and decisions remain readable in a finished session", async (t) => {
  const { page, button, session } = await desk(t);
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key));
    saved.dark = true;
    saved.confirmDecision = true;
    saved.notes["DEP-001"] = [
      {
        author: "Operator 01",
        at: new Date().toISOString(),
        id: "fixture",
        private: true,
        text: "Old note",
        doc: {
          type: "doc",
          content: [
            {
              type: "paragraph",
              content: [
                {
                  type: "text",
                  text: "Old note",
                  marks: [{ type: "textStyle", attrs: { color: "#0c2bc4" } }],
                },
              ],
            },
          ],
        },
      },
    ];
    localStorage.removeItem(key + ".preferences");
    localStorage.setItem(key, JSON.stringify(saved));
  }, sessionKey);
  await page.reload();
  const note = page.locator(".note-body").getByText("Old note");
  await note.waitFor();
  assert.equal(
    await note.evaluate((el) => getComputedStyle(el).color),
    "rgb(146, 186, 255)",
  );
  await button("Edit comment").click();
  const edited = page.locator(".ProseMirror").getByText("Old note");
  await edited.waitFor();
  assert.equal(
    await edited.evaluate((el) => getComputedStyle(el).color),
    "rgb(146, 186, 255)",
  );
  await button("Cancel").click();
  for (const id of ["DEP-001", "DEP-002", "DEP-003", "DEP-004"]) {
    await button("Copy " + id).waitFor();
    await button("Approve").click();
    await button("Approve deposit").click();
  }
  await button("Restart demo").waitFor();
  await page.evaluate((key) => {
    const saved = JSON.parse(localStorage.getItem(key));
    delete saved.decisions[0].documents;
    localStorage.setItem(key, JSON.stringify(saved));
  }, sessionKey);
  await page.reload();
  await button("Restart demo").waitFor();
  await page.keyboard.press("Control+k");
  await page.getByLabel("Search decisions").fill("REF-001");
  await page.locator(".decision-entry").click();
  await page.locator(".review-notes summary").click();
  await note.waitFor();
  await button("View reviewed documents").click();
  await page.getByText(/Only original documents/).waitFor();
  await page.locator(".document-dialog img[src$='.png']").waitFor();
  assert.equal((await session()).decisions.length, 4);
  assert.deepEqual((await session()).queue, []);
});

test("Live queue uses a matching heading, four compact tags and a separate total", async (t) => {
  const { page, button } = await desk(t);
  await page.setViewportSize({ width: 2259, height: 1201 });
  await button("Open operator menu").click();
  const queue = page.getByRole("group", { name: "My queue" });
  await queue.waitFor();
  // Wait for the drawer to finish sliding before measuring the heading.
  await queue.hover();
  const pairs = await queue.locator(".ant-tag").evaluateAll((items) =>
    items.map((item) => {
      const count = item.querySelector("strong");
      const label = document.createRange();
      label.selectNodeContents(item.firstChild);
      return {
        gap:
          count.getBoundingClientRect().left -
          label.getBoundingClientRect().right,
        labelSize: getComputedStyle(item).fontSize,
        countSize: getComputedStyle(count).fontSize,
      };
    }),
  );
  assert.equal(pairs.length, 4);
  for (const { gap, labelSize, countSize } of pairs) {
    assert.ok(gap >= 4 && gap <= 8, `Unexpected gap of ${gap}px`);
    assert.equal(countSize, labelSize);
  }
  const headingStyle = (el) => {
    const { fontSize, fontWeight, color } = getComputedStyle(el);
    return { fontSize, fontWeight, color };
  };
  const live = button("Live queue");
  const style = await live.evaluate(headingStyle);
  for (const name of ["Your activity", "Team workload"]) {
    const heading = page.getByRole("heading", { name });
    assert.deepEqual(style, await heading.evaluate(headingStyle));
  }
  const tags = await queue.boundingBox();
  const total = await page.locator(".queue-amount").boundingBox();
  assert.ok(total.y >= tags.y + tags.height);
  const before = await live.boundingBox();
  await live.hover();
  assert.deepEqual(await live.boundingBox(), before);
  assert.deepEqual(await queue.boundingBox(), tags);
  assert.equal(
    await live.evaluate((el) => getComputedStyle(el).borderWidth),
    "0px",
  );
  await live.click();
  await button("Events for DEP-001").waitFor();
});

test("Team workload breaks down the sample totals by provider and queue state", async (t) => {
  const { page, button } = await desk(t);
  await button("Open operator menu").click();
  const menu = page.locator(".menu");
  const groups = menu.locator(".ant-collapse-header");
  const methods = ["Bank transfer", "Card payment", "Digital wallet"];
  for (const [tab, total] of [
    ["Deposits", 74],
    ["Withdrawals", 186],
    ["Refunds", 3],
  ]) {
    await menu.getByText(tab + " " + total, { exact: true }).click();
    let sum = 0;
    for (const [i, method] of methods.entries()) {
      const heading = groups.nth(i);
      if ((await heading.getAttribute("aria-expanded")) !== "true")
        await heading.click();
      const count = Number(await heading.locator("strong").innerText());
      if (!count) {
        await menu.getByText("No open refunds for this method.").waitFor();
        continue;
      }
      const table = menu.getByRole("table", { name: tab + " · " + method });
      await table.waitFor();
      const rows = await table
        .locator("tbody tr")
        .evaluateAll((items) =>
          items.map((item) =>
            Array.from(item.cells, (cell) => cell.textContent),
          ),
        );
      let subtotal = 0;
      for (const [, waiting, reviewing, longest] of rows) {
        subtotal += Number(waiting) + Number(reviewing);
        assert.equal(longest === "—", Number(waiting) === 0);
      }
      assert.equal(subtotal, count);
      sum += subtotal;
    }
    assert.equal(sum, total);
  }
});

test("Decision history reverses smoothly and retains selection when motion is disabled", async (t) => {
  const { page, button } = await desk(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button("Approve").click();
  await button("Approve deposit").click();
  await button("Copy DEP-002").waitFor();
  await button("Decision history").click();
  const entry = page.locator(".decision-entry");
  const panel = page.locator(".decision-panel");
  await entry.waitFor();
  const properties = await entry.evaluate(async (el) => {
    el.click();
    await new Promise(requestAnimationFrame);
    const animations = el.nextElementSibling.getAnimations();
    for (const animation of animations) animation.playbackRate = 0.1;
    return animations.map((a) => a.transitionProperty);
  });
  assert.ok(properties.includes("grid-template-rows"));
  assert.equal(await panel.evaluate((el) => el.inert), true);
  await entry.click();
  await button("View reviewed documents").waitFor();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.waitForFunction(() => {
    const panel = document.querySelector(".decision-panel");
    return panel && getComputedStyle(panel).transitionDuration === "0s";
  });
  assert.equal(await entry.getAttribute("aria-expanded"), "true");
  await entry.press("Enter");
  assert.equal(await panel.evaluate((el) => el.offsetHeight), 0);
  await entry.press("Enter");
  assert.equal(await panel.evaluate((el) => el.getAnimations().length), 0);
  await button("View reviewed documents").waitFor();
});

test("A deferred deposit returns after reload without interrupting review, and both decisions remain in history", async (t) => {
  const { page, button, session, search } = await desk(t, { clock: true });
  const dialog = page.getByRole("dialog");
  const chooseReason = async (name) => {
    await dialog.locator(".ant-select").click();
    await page.getByRole("option", { name }).click();
  };
  await button("Skip").click();
  await chooseReason("Waiting for client response");
  await dialog.locator("input[inputmode=numeric]").fill("1");
  await dialog.locator("textarea").fill("Confirm the payer of REF-001.");
  await button("Skip deposit").click();
  await button("Copy DEP-002").waitFor();

  await page.locator(".live-trigger").click();
  await page.getByText("Skipped 1", { exact: true }).click();
  await button("Return now · DEP-001").waitFor();
  await page.keyboard.press("Escape");
  const amount = page.getByLabel("Amount in USD");
  await amount.fill("900");
  await amount.press("Tab");
  await button("Approve").click();
  await dialog.getByText(/50\.00 USD above receipt/).waitFor();
  await button("Cancel").click();
  await button("Reset amount").click();
  await button("Approve").click();
  await button("Copy DEP-003").waitFor();
  await page.reload();
  await button("Copy DEP-003").waitFor();
  await page.clock.fastForward(61000);
  await page.waitForFunction(
    (key) => JSON.parse(localStorage.getItem(key)).queue.includes("DEP-001"),
    sessionKey,
  );
  const { queue, decisions } = await session();
  assert.deepEqual(queue, ["DEP-003", "DEP-004", "DEP-001"]);
  assert.ok(decisions[0].returnedAt);
  assert.equal(decisions[1].snapshot.amount, 850);

  await search("DEP-001");
  await page.getByText("Returned by timer").waitFor();
  await button("Skip details for DEP-001").click();
  await page
    .getByRole("tooltip")
    .getByText("Confirm the payer of REF-001.")
    .waitFor();
  await page.keyboard.press("Escape");
  await button("Decline").click();
  await chooseReason("Payer mismatch");
  await dialog.locator("textarea").fill("No matching receipt for REF-001.");
  await button("Decline deposit").click();
  await button("Copy DEP-003").waitFor();
  await page.reload();
  await button("Decision history").click();
  await dialog.getByText("No matching receipt for REF-001.").waitFor();
  assert.equal(await dialog.locator(".decision-entry").count(), 3);
  await dialog.getByRole("textbox").fill("Skipped");
  assert.equal(await dialog.locator(".decision-entry").count(), 1);
  await dialog.locator(".decision-entry").last().click();
  await dialog.getByText("Skip reason").waitFor();
  await dialog.getByText("Confirm the payer of REF-001.").waitFor();
});

test("IME confirmation keeps the amount draft. External ID survives blur, reload and decisions", async (t) => {
  const { page, session, button } = await desk(t);
  const amount = page.getByLabel("Amount in USD");
  await amount.fill("200");
  for (const key of ["Enter", "Escape"]) {
    await amount.dispatchEvent("keydown", {
      key,
      isComposing: true,
      bubbles: true,
    });
    assert.equal(
      await amount.evaluate((el) => document.activeElement === el),
      true,
    );
    assert.equal(await amount.inputValue(), "200");
    assert.deepEqual((await session()).edits, {});
  }
  await amount.press("Escape");
  const field = page.getByLabel("External ID");
  await field.fill("first");
  await field.blur();
  assert.equal((await session()).edits["DEP-001"].external, "first");
  await field.fill("reload");
  await page.reload();
  await page.waitForFunction(
    () => document.querySelector("#external-id")?.value === "reload",
  );
  await field.fill("last");
  await button("Approve").click();
  await button("Approve deposit").click();
  await button("Copy DEP-002").waitFor();
  assert.equal((await session()).edits["DEP-001"].external, "last");
  await button("Undo").click();
  await button("Copy DEP-001").waitFor();
  assert.equal(await field.inputValue(), "last");
});

test("in-flight PDF belongs to the initial request, paging keeps focus and invalid files stay listed", async (t) => {
  const { page, search, button } = await desk(t);
  const blank = await browser.newPage();
  const buffer = await blank.pdf({ pageRanges: "1" });
  await blank.setContent('<p style="break-after:page">First</p><p>Second</p>');
  const pages = await blank.pdf();
  await blank.close();
  const waiting = Promise.withResolvers();
  await page.route("**/pdfPreview-*.js", async (route) => {
    await waiting.promise;
    await route.continue();
  });
  const input = page.locator(".proof input[type=file]");
  const started = page.waitForRequest("**/pdfPreview-*.js");
  await input.setInputFiles({
    name: "sample.pdf",
    mimeType: "application/pdf",
    buffer: pages,
  });
  await started;
  await page.getByText("Processing document…").waitFor();
  assert.ok(await button("Approve").isDisabled());
  await search("DEP-002");
  waiting.resolve();
  await page.getByText(/DEP-001 · File saved/).waitFor();
  assert.equal(await page.locator(".proof").getByText("sample.pdf").count(), 0);
  await search("DEP-001");
  await page.locator(".proof img[src^=blob]").waitFor();
  await button("Next page").focus();
  await page.keyboard.press("Enter");
  await page.getByText("Page 2 of 2").waitFor();
  assert(
    await button("Next page").evaluate((el) => el === document.activeElement),
  );
  await button("Previous page").click();
  await page.getByText("Page 1 of 2").waitFor();
  await input.setInputFiles([
    { name: "empty.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(0) },
    {
      name: "broken.png",
      mimeType: "image/png",
      buffer: Buffer.from("invalid"),
    },
    { name: "valid.pdf", mimeType: "application/pdf", buffer },
  ]);
  await page.locator(".document-source").getByText("valid.pdf").waitFor();
  assert.equal(await page.locator(".upload-errors li").count(), 2);
  await button("Retry").waitFor();
  await button("Dismiss").click();
  await page.reload();
  await page.locator(".document-source").getByText("valid.pdf").waitFor();
});

test("editor loads on demand without dropping the first keys, formatting or request drafts", async (t) => {
  const { page, button, search, session } = await desk(t);
  assert(
    !(await page.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((r) => r.name.includes("/editor-")),
    )),
  );
  const field = page.getByRole("textbox", { name: "Comment", exact: true });
  await field.click();
  await page.keyboard.type("Quick typing ", { delay: 4 });
  await page.locator(".ProseMirror").waitFor();
  await button("Bold").click();
  await page.keyboard.type("test");
  await page.keyboard.press("Enter");
  await page.locator(".note-body strong").first().waitFor();
  assert.equal((await session()).notes["DEP-001"][0].text, "Quick typing test");
  await field.click();
  await page.keyboard.type("Draft text");
  await button("Edit comment").click();
  await button("Cancel").click();
  await button("Collapse comments").click();
  await page.getByRole("button", { name: /^Open comments/ }).click();
  await page.locator(".ProseMirror").getByText("Draft text").waitFor();
  await search("DEP-002");
  await search("DEP-001");
  await page.locator(".ProseMirror").getByText("Draft text").waitFor();
});

test("desktop layout keeps decisions in view including after Skip, and reduced motion disables waves", async (t) => {
  const { page, button } = await desk(t);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button("Skip").click();
  const dlg = page.getByRole("dialog");
  await dlg.locator(".ant-select").click();
  await page.getByRole("option", { name: "Technical issue" }).click();
  await button("Skip deposit").click();
  await button("Copy DEP-002").waitFor();
  for (const width of [1440, 1366, 1280, 1200, 1199, 1024, 1920]) {
    await page.setViewportSize({ width, height: 720 });
    await page.waitForFunction(
      (w) => !!document.querySelector(".show-comments") === w < 1360,
      width,
    );
    const ok = await page.evaluate(() => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        rect(".decision-bar").bottom <= innerHeight + 1 &&
        rect(".proof").top === rect(".desk-card").top &&
        rect(".work-controls").right <= rect(".decisions").left &&
        rect(".decisions").right <= rect(".skip-controls").left
      );
    });
    assert.ok(ok, "layout at " + width);
  }
  await button("Undo").click();
  await button("Copy DEP-001").waitFor();
  await button("Approve").click();
  await button("Approve deposit").waitFor();
  assert.equal(await page.locator(".ant-wave").count(), 0);
});

test("receipt uses the light preview and switches to the original for zoom and download", async (t) => {
  const { page, button } = await desk(t);
  const proof = page.locator(".proof");
  await proof.locator("img[src$='.webp']").waitFor();
  assert.equal(
    await proof.locator("a[download]").getAttribute("href"),
    "/documents/receipt-001.png",
  );
  await button("Zoom in").click();
  await proof.locator("img[src$='.png']").waitFor();
  await button("Expand document viewer").click();
  await page.getByRole("dialog").locator("img[src$='.png']").waitFor();
  await page.keyboard.press("Escape");
  await page.route("**/receipt-001.webp", (r) => r.abort());
  await page.reload();
  await proof.locator("img[src$='.png']").waitFor();
});
test("comments drawer keeps draft and Enter sends exactly once even while Tiptap is loading", async (t) => {
  const { page, button, session } = await desk(t);
  const wait = Promise.withResolvers();
  await page.route("**/editor-*.js", async (route) => {
    await wait.promise;
    await route.continue();
  });
  await page.setViewportSize({ width: 1199, height: 800 });
  await page.getByRole("button", { name: /^Open comments/ }).click();
  const input = page.getByRole("textbox", { name: "Comment", exact: true });
  await input.fill("Send immediately");
  await input.press("Enter");
  await page.getByText("Send immediately").waitFor();
  await input.fill("still typing");
  wait.resolve();
  await page.locator(".ProseMirror").getByText("still typing").waitFor();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /^Open comments/ }).click();
  await page.locator(".ProseMirror").getByText("still typing").waitFor();
  assert.equal(
    (await session()).notes["DEP-001"].filter(
      (n) => n.text === "Send immediately",
    ).length,
    1,
  );
});

test("A failed write keeps the pending shift, retries once and never covers checks", async (t) => {
  const { page, button, session, search } = await desk(t);
  await page.setViewportSize({ width: 1280, height: 720 });
  await search("DEP-002");
  await page.evaluate((key) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (key === name)
        throw new DOMException("Test quota", "QuotaExceededError");
      return write.call(this, name, value);
    };
    window.restoreWrites = () => {
      Storage.prototype.setItem = write;
    };
  }, sessionKey);
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  await page.getByText(/Shift not saved/).waitFor();
  assert.equal((await session()).decisions.length, 0);
  assert.equal(
    await page
      .locator(".undo-snackbar")
      .getByText(/Approved/)
      .count(),
    0,
  );
  for (const name of ["General", "Trade", "Balance", "Deposit totals"])
    await button(name).click({ trial: true, timeout: 1000 });
  await page.evaluate(() => window.restoreWrites());
  await button("Retry save").click();
  await page.getByText(/Shift not saved/).waitFor({ state: "hidden" });
  await page.reload();
  await button("Copy DEP-001").waitFor();
  const saved = await session();
  assert.equal(saved.decisions.length, 1);
  assert.equal(saved.decisions[0].id, "DEP-002");
  assert.equal(saved.events.filter((e) => e.title === "Approved").length, 1);
});

test("Settings errors leave decisions saved and can be retried independently", async (t) => {
  const { page, button, session, search } = await desk(t);
  await page.evaluate((key) => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (name, value) {
      if (name === key + ".preferences") {
        Storage.prototype.setItem = write;
        throw new DOMException("Test quota", "QuotaExceededError");
      }
      return write.call(this, name, value);
    };
  }, sessionKey);
  await button("Open operator menu").click();
  await button("Theme").click();
  await page.keyboard.press("Escape");
  await page.getByText(/Settings not saved/).waitFor();
  await search("DEP-002");
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  assert.equal((await session()).decisions.length, 1);
  await button("Retry save").click();
  await page.reload();
  await button("Copy DEP-001").waitFor();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
});

test("Unreadable shift is preserved until explicit replacement", async (t) => {
  const { page, button, session, search } = await desk(t);
  await search("DEP-002");
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  const original = await session();
  const corrupt = { ...original, events: {} };
  const write = (value) =>
    page.evaluate(
      ([key, data]) => localStorage.setItem(key, JSON.stringify(data)),
      [sessionKey, value],
    );
  await write(corrupt);
  await page.reload();
  await button("Start a new shift").click();
  await button("Cancel").click();
  assert.deepEqual(await session(), corrupt);
  await write(original);
  await button("Try again").click();
  await button("Copy DEP-001").waitFor();
  assert.equal((await session()).decisions.length, 1);
  await write(corrupt);
  await page.reload();
  await button("Start a new shift").click();
  await button("Replace shift").click();
  await button("Sign in").click();
  await button("Start shift").click();
  await button("Approve").waitFor();
  assert.equal((await session()).decisions.length, 0);
});

test("Panel import failure supports dismissal and retry without losing the ticket", async (t) => {
  const { page, button } = await desk(t);
  await page.getByLabel("External ID").fill("keep-reference");
  for (const [chunk, trigger, target] of [
    ["LiveDesk", page.locator(".live-trigger"), "All events"],
    ["DeskPanel", button("Open operator menu"), "Theme"],
  ]) {
    const pattern = "**/" + chunk + "-*.js";
    await page.route(pattern, (route) => route.abort());
    await trigger.click();
    await button("Try again").waitFor();
    await page.keyboard.press("Escape");
    await button("Try again").waitFor({ state: "hidden" });
    await trigger.click();
    await button("Try again").waitFor();
    await page.unroute(pattern);
    await button("Try again").click();
    await button(target).waitFor();
    await page.keyboard.press("Escape");
    await button(target).waitFor({ state: "hidden" });
    assert.equal(
      await page.getByLabel("External ID").inputValue(),
      "keep-reference",
    );
    await button("Copy DEP-001").waitFor();
  }
});

test("Zoomed desktop retains live arrivals, corrections and history without obscuring checks", async (t) => {
  const { page, button, session } = await desk(t, { clock: true });
  await page.setViewportSize({ width: 1920, height: 1080 });
  await page.getByLabel("Amount in USD").fill("1990");
  await page.keyboard.press("Tab");
  await page.setViewportSize({ width: 960, height: 540 });
  await button("Add correction details").click();
  await button("Cancel").click();
  await page.clock.fastForward(90500);
  await page.getByText("DEP-005 added to the queue").waitFor();
  await button("Balance").click({ timeout: 1200 });
  await button("Close details").click();
  await page.clock.fastForward(90500);
  assert.equal((await session()).arrivals.length, 2);
  await page.locator(".live-trigger").click();
  await page.getByText("Active 6", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await button("Event history").click();
  await page.getByLabel("Search events").waitFor();
  await page.keyboard.press("Escape");
  await page.locator(".receipt-amount").click();
  await button("Balance").click({ timeout: 1200 });
  assert.equal((await session()).queue[0], "DEP-001");
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.setViewportSize({ width: 1920, height: 1080 });
  assert.equal((await session()).arrivals.length, 2);
});

test("Undo shortcut and history undo only reverse the last available decision", async (t) => {
  const { page, button, session, search } = await desk(t);
  await search("DEP-002");
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  await page.keyboard.press("Control+Alt+z");
  await button("Copy DEP-002").waitFor();
  assert.equal((await session()).decisions.length, 0);
  await button("Approve").click();
  await button("Decision history").click();
  await button("Undo decision · DEP-002").click();
  await button("Copy DEP-002").waitFor();
  assert.equal((await session()).decisions.length, 0);
});

test("Skipped shows the return date, and Queue restores the selected row and tab", async (t) => {
  const { page, button } = await desk(t);
  await page.setViewportSize({ width: 1280, height: 720 });
  await button("Skip").click();
  const dialog = page.getByRole("dialog");
  await dialog.locator(".ant-select").click();
  await page.getByRole("option", { name: "Technical issue" }).click();
  await dialog.locator("input[inputmode=numeric]").fill("1440");
  await button("Skip deposit").click();
  await button("Copy DEP-002").waitFor();
  await page.getByLabel("Amount in USD").fill("900");
  await page.keyboard.press("Tab");
  for (const label of ["Trading account", "Account currency"]) {
    const field = await page.getByText(label, { exact: true }).boundingBox();
    const feedback = await page.locator(".undo-snackbar").boundingBox();
    assert.ok(field.y + field.height <= feedback.y, label);
  }
  await page.locator(".live-trigger").click();
  await page.getByText("Skipped 1", { exact: true }).click();
  await page.getByText(/Returns 24\.08\.2025/).waitFor();
  await button("Events for DEP-001").click();
  await button("Queue").click();
  await button("Return now · DEP-001").waitFor();
  assert.ok(
    await button("Events for DEP-001").evaluate(
      (el) => el === document.activeElement,
    ),
  );
});

test("Duplicate file names have stable IDs through selection, removal and reload", async (t) => {
  const { page, button, session } = await desk(t);
  const { readFile } = await import("node:fs/promises");
  const files = await Promise.all(
    ["002", "003"].map(async (id) => ({
      name: "receipt.png",
      mimeType: "image/png",
      buffer: await readFile("public/documents/receipt-" + id + ".png"),
    })),
  );
  await page.locator(".proof input[type=file]").setInputFiles(files);
  await button("Remove file").waitFor();
  const ids = (await session()).events
    .filter((e) => e.title === "File uploaded")
    .map((e) => e.attachmentId);
  assert.ok(ids[0] && ids[1] && ids[0] !== ids[1]);
  await page.locator(".proof .document-picker .ant-select").click();
  await page
    .locator(".ant-select-item-option")
    .filter({ hasText: ids[0].slice(0, 8) })
    .click();
  await button("Remove file").click();
  await button("Remove").click();
  await page.waitForFunction(
    (key) =>
      JSON.parse(localStorage.getItem(key)).events.some(
        (e) => e.title === "File removed",
      ),
    sessionKey,
  );
  await page.reload();
  await button("Event history").click();
  const log = page.locator(".event-log");
  await log.getByText("File removed").waitFor();
  for (const [index, count] of [
    [0, 3],
    [1, 1],
  ])
    assert.equal(
      await log
        .getByText("#" + ids[index].slice(0, 8), { exact: false })
        .count(),
      count,
    );
});

test("Long correction paste is recoverable and receipt prefix finds saved details", async (t) => {
  const { page, button, session, search } = await desk(t);
  await page.locator(".live-trigger").click();
  await button("Receive next").click();
  await page.keyboard.press("Escape");
  await search("DEP-005");
  await button("Use receipt amount · 740.00 USD").click();
  await button("Add correction details").click();
  const field = page.getByRole("dialog").locator("textarea");
  const text = "a".repeat(499) + "ENDOFNOTE";
  await field.fill(text);
  await button("Save details").click();
  await page.getByText(/Shorten the comment/).waitFor();
  assert.equal(await field.inputValue(), text);
  assert.equal((await session()).events.filter((e) => e.correction).length, 0);
  await field.fill(text.slice(-500));
  await button("Save details").click();
  await button("Event history").click();
  const filter = page.getByLabel("Search events");
  await filter.fill("REF-005");
  const rows = page.locator(".event-row");
  await rows.getByText(text.slice(-500)).waitFor();
  const count = await rows.count();
  await filter.fill("REF-00");
  assert.equal(await rows.count(), count);
  assert.ok(count > 0);
});

test("Paused arrivals distinguish a clear queue from the end of the shift", async (t) => {
  const { page, button, session } = await desk(t);
  await page.locator(".live-trigger").click();
  await page.getByRole("switch", { name: "Automatic arrivals" }).click();
  await page.keyboard.press("Escape");
  for (const id of ["DEP-001", "DEP-002", "DEP-003", "DEP-004"]) {
    await button("Copy " + id).waitFor();
    await button("Approve").click();
    if (id === "DEP-001" || id === "DEP-004")
      await button("Approve deposit").click();
  }
  await page.getByText("Automatic arrivals paused · 6 remaining").waitFor();
  await page.locator(".shift-summary").getByText("4,700.00 USD").waitFor();
  const downloading = page.waitForEvent("download");
  await button("Export CSV").click();
  const { readFile } = await import("node:fs/promises");
  const csv = await readFile(await (await downloading).path(), "utf8");
  assert.equal(csv.split("\r\n").length, 5);
  assert.ok(!csv.includes("DEP-005"));
  await button("Settings").click();
  await page.getByText("Confirm all approvals").waitFor();
  await page.keyboard.press("Escape");
  await button("Stop work").click();
  await button("Resume work").click();
  await button("Receive next").click();
  await button("Copy DEP-005").waitFor();
  assert.equal((await session()).arrivals.length, 1);
});

test("Manual approval waits for the PDF, records evidence and reopens the verified page", async (t) => {
  const { page, button, search, session } = await desk(t);
  const blank = await browser.newPage();
  await blank.setContent('<p style="break-after:page">First</p><p>Second</p>');
  const buffer = await blank.pdf();
  await blank.close();
  await search("DEP-002");
  const gate = Promise.withResolvers();
  await page.route("**/pdfPreview-*.js", async (route) => {
    await gate.promise;
    await route.continue();
  });
  await page.locator(".proof input[type=file]").setInputFiles({
    name: "training.pdf",
    mimeType: "application/pdf",
    buffer,
  });
  await page.getByText("Processing document…").waitFor();
  assert.ok(await button("Approve").isDisabled());
  gate.resolve();
  await button("Next page").click();
  await page.getByText("Page 2 of 2").waitFor();
  await button("Approve").click();
  await button("Approve deposit").click();
  await page.getByText("Choose the document you checked.").waitFor();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByText(/Reviewed attachment · training/).click();
  await page
    .getByRole("dialog")
    .getByText(/Page 2/)
    .waitFor();
  const submit = await button("Approve deposit").boundingBox();
  assert.ok(submit.y + submit.height <= 720);
  await button("Approve deposit").click();
  await page.getByText(/Verify the attachment before/).waitFor();
  await page.getByText("I verified this attachment manually").click();
  await button("Approve deposit").click();
  await button("Copy DEP-001").waitFor();
  const decision = (await session()).decisions[0];
  assert.deepEqual(decision.basis, {
    kind: "attachment",
    id: decision.documents.selected,
    verified: true,
  });
  assert.equal(decision.documents.page, 2);
  await page.reload();
  await button("Decision history").click();
  await page.getByText(/Manually verified · training/).waitFor();
  await button("View reviewed documents").click();
  await page.locator(".document-dialog").getByText("Page 2 of 2").waitFor();
  await page.locator(".document-dialog img[src^=blob]").waitFor();
});

test("Upload failure requires an explicit original, and closed local drafts remain accessible", async (t) => {
  const { page, button, search, session } = await desk(t);
  await search("DEP-002");
  await button("Jira").click();
  await page.getByLabel("Issue description").fill("Private demo text");
  await button("Save draft").click();
  await page.locator(".proof input[type=file]").setInputFiles({
    name: "empty.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.alloc(0),
  });
  await button("Dismiss").click();
  await button("Approve").click();
  await page.getByRole("radio", { name: /Original/ }).check();
  await button("Approve deposit").click();
  await button("Copy DEP-001").waitFor();
  const saved = await session();
  assert.equal(saved.decisions[0].basis.kind, "original");
  assert.ok(!JSON.stringify(saved.events).includes("Private demo text"));
  await page.locator(".live-trigger").click();
  await page.getByText("Closed 1", { exact: true }).click();
  await page.getByText("Jira draft · DEP-002").click();
  await page.getByText("Private demo text").waitFor();
});

test("Large event logs expand in batches and filter beyond the first batch", async (t) => {
  const { page, button } = await desk(t);
  await page.evaluate((key) => {
    const s = JSON.parse(localStorage.getItem(key));
    s.events = Array.from({ length: 3000 }, (_, i) => ({
      id: "DEP-001",
      title: i ? "Test event" : "Oldest record",
      at: s.startedAt - 3000 + i,
      actor: "System",
      group: "Queue",
    }));
    localStorage.setItem(key, JSON.stringify(s));
  }, sessionKey);
  await page.reload();
  await button("Event history").click();
  const rows = page.locator(".event-log li");
  await button("Show earlier").waitFor();
  assert.equal(await rows.count(), 100);
  await button("Show earlier").click();
  assert.equal(await rows.count(), 200);
  const search = page.getByLabel("Search events");
  await search.fill("Oldest record");
  await page.getByText("Oldest record").waitFor();
  assert.equal(await rows.count(), 1);
  await search.clear();
  assert.equal(await rows.count(), 100);
});

test("General and approval show the same provider and External ID conflict", async (t) => {
  const { page, button, search, session } = await desk(t);
  const external = page.getByLabel("External ID");
  await external.fill("EXT-17");
  await external.press("Tab");
  await search("DEP-002");
  await external.fill("EXT-17");
  await external.press("Tab");
  const general = button("General");
  assert.equal(await general.getAttribute("aria-description"), "Passed");
  await page.locator(".fields .ant-select").last().click();
  await page.getByRole("option", { name: /HSBC/ }).click();
  await page
    .locator("#reference-matches")
    .filter({ hasText: /DEP-001 · Pending/ })
    .waitFor();
  await button("DEP-001 · Pending").click();
  await page.locator(".details-popover").getByText("REF-001").waitFor();
  await page.keyboard.press("Escape");
  assert.equal((await session()).queue[0], "DEP-002");
  assert.equal(await general.getAttribute("aria-description"), "Needs review");
  await general.click();
  const popover = page.locator(".details-popover");
  await popover.getByText("Visa", { exact: true }).waitFor();
  await popover.getByText("HSBC", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await button("Approve").click();
  await page
    .getByRole("alert")
    .getByText(/Same External ID at HSBC on DEP-001/)
    .waitFor();
  await button("Approve deposit").click();
  await button("Copy DEP-001").waitFor();
  const warnings = (await session()).decisions[0].reviewWarnings;
  assert.ok(warnings.some((text) => text.includes("DEP-001 · Pending")));
  assert.ok(warnings.some((text) => text.includes("Visa to HSBC")));
});

const emptyPdf = {
  name: "empty.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.alloc(0),
};

async function prepareHandoff(button) {
  await button("Open operator menu").click();
  await button("Hand over shift").click();
  await button("Hand over to Operator 02").waitFor();
}

test("A failed upload requires a source after reload and handoff, until a successful retry", async (t) => {
  const { page, button, search, session } = await desk(t);
  await search("DEP-002");
  const input = page.locator(".proof input[type=file]");
  await input.setInputFiles(emptyPdf);
  await button("Dismiss").click();
  await page.reload();
  await button("Approve").click();
  await page.getByRole("radio", { name: /Original receipt/ }).waitFor();
  await button("Cancel").click();
  await button("Balance").click();
  await page.keyboard.press("Escape");
  await prepareHandoff(button);
  await button("Hand over to Operator 02").click();
  const item = page.locator(".handoff-row").first();
  await item.locator("summary").click();
  await item.getByText(/Upload failed/).waitFor();
  await button("Accept as Operator 02").click();
  await page
    .locator(".proof")
    .getByText(/Upload failed/)
    .waitFor();
  await button("Approve").click();
  await button("Approve deposit").click();
  await page.getByText("Choose the document you checked.").waitFor();
  assert.equal((await session()).decisions.length, 0);
  await button("Cancel").click();
  await input.setInputFiles("public/documents/receipt-002.png");
  await button("Remove file").click();
  await button("Remove").click();
  await button("Remove file").waitFor({ state: "hidden" });
  await page.reload();
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  assert.equal((await session()).decisions[0].operator, "Operator 02");
});

test("Original preview gates approval during load and supports retry and explicit manual review", async (t) => {
  const { page, button, search, session } = await desk(t);
  const gate = Promise.withResolvers();
  const pattern = "**/documents/receipt-002.png";
  await page.route(pattern, async (route) => {
    await gate.promise;
    await route.abort();
  });
  await search("DEP-002");
  await page.getByText("Processing document…").waitFor();
  assert.ok(await button("Approve").isDisabled());
  gate.resolve();
  await button("Retry preview").waitFor();
  await button("Approve").click();
  await button("Approve deposit").click();
  await page.getByText("Choose the document you checked.").waitFor();
  assert.equal((await session()).decisions.length, 0);
  await button("Cancel").click();
  await page.unroute(pattern);
  await button("Retry preview").click();
  await page.locator(".proof img[src$='receipt-002.png']").waitFor();
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  await button("Undo").click();
  await page.route(pattern, (route) => route.abort());
  await page.reload();
  await button("Retry preview").waitFor();
  await button("Approve").click();
  await page
    .getByRole("radio", { name: /I verified the original file/ })
    .check();
  await button("Approve deposit").click();
  await button("Copy DEP-001").waitFor();
  assert.deepEqual((await session()).decisions[0].basis, { kind: "original" });
});

test("Recovery preserves the exact stored data for duplicate IDs and invalid nested records", async (t) => {
  const { page, button, session } = await desk(t);
  await page.getByLabel("External ID").fill("LOCAL");
  await page.keyboard.press("Tab");
  const original = await session();
  const corrupt = structuredClone(original);
  delete corrupt.edits["DEP-001"].external;
  for (const data of [
    { ...original, queue: ["DEP-001", ...original.queue] },
    { ...original, queue: ["DEP-009", ...original.queue.slice(1)] },
    { ...original, notes: { "DEP-001": [null] } },
    corrupt,
  ]) {
    const raw = JSON.stringify(data, null, 2);
    await page.evaluate(
      ([key, text]) => localStorage.setItem(key, text),
      [sessionKey, raw],
    );
    await page.reload();
    await button("Try again").waitFor();
    assert.equal(
      await page.evaluate((k) => localStorage.getItem(k), sessionKey),
      raw,
    );
  }
});

test("Handoff notes survive amount repair and keep overlong input until edited", async (t) => {
  const { page, button, session } = await desk(t);
  const amount = page.getByLabel("Amount in USD");
  await amount.fill("1999.999");
  await amount.press("Tab");
  await prepareHandoff(button);
  const note = page.getByLabel("Shift note (optional)");
  const step = page.getByLabel("Next step for DEP-001");
  const send = button("Hand over to Operator 02");
  const long = "x".repeat(500) + " HOLD";
  await note.fill(long);
  await step.fill(long.slice(-255));
  assert.equal(
    await page.getByText("Remove 5 characters to continue.").count(),
    2,
  );
  await page.keyboard.press("Escape");
  assert.ok(!JSON.stringify(await session()).includes("HOLD"));
  await amount.fill("2000");
  await amount.press("Tab");
  await prepareHandoff(button);
  assert.equal(await note.inputValue(), long);
  assert.equal(await step.inputValue(), long.slice(-255));
  await note.fill(long.slice(-500));
  assert.ok(await send.isDisabled());
  await step.fill(long.slice(-250));
  await send.click();
  await button("Accept as Operator 02").waitFor();
  const h = (await session()).pendingHandoff;
  assert.equal(h.note, long.slice(-500));
  assert.equal(h.items[0].nextStep, long.slice(-250));
  await button("Recall handoff").click();
  await prepareHandoff(button);
  assert.equal(await note.inputValue(), "");
  assert.equal(await step.inputValue(), "");
});

test("The author can recover a closed request's unsent comment after Undo expires", async (t) => {
  const { page, button, search, session } = await desk(t, { clock: true });
  await search("DEP-002");
  await page.getByRole("textbox", { name: "Comment", exact: true }).click();
  const text = "Private unsent text";
  await page.keyboard.type(text);
  await page.locator(".ProseMirror").getByText(text).waitFor();
  await button("Approve").click();
  await button("Copy DEP-001").waitFor();
  await page.clock.fastForward(9000);
  await button("Undo").waitFor({ state: "hidden" });
  await prepareHandoff(button);
  await page.getByText(/Review unsent comments/).click();
  const drafts = page.locator(".unsent-comments");
  await drafts.getByText(text).waitFor();
  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: {
        writeText: async (value) => {
          window.copiedDraft = value;
        },
      },
    });
  });
  await drafts.getByRole("button", { name: /Copy/i }).click();
  assert.equal(await page.evaluate(() => window.copiedDraft), text);
  assert.ok(await button("Hand over to Operator 02").isDisabled());
  await page.getByText(/Discard unsent comments on DEP-002/).click();
  await button("Hand over to Operator 02").click();
  await button("Accept as Operator 02").click();
  await button("Copy DEP-001").waitFor();
  assert.ok(!JSON.stringify(await session()).includes(text));
  assert.equal(await page.getByText(text).count(), 0);
});

test("Returned handoff keeps Skip details keyboard accessible and the receipt beside the amount at zoom", async (t) => {
  const { page, button, search } = await desk(t);
  await page.setViewportSize({ width: 1280, height: 720 });
  const dialog = page.getByRole("dialog");
  await button("Skip").click();
  await dialog.locator(".ant-select").click();
  await page.getByRole("option", { name: "Technical issue" }).click();
  await dialog.locator("textarea").fill("Verify this transfer. ".repeat(100));
  await button("Skip deposit").click();
  await button("Copy DEP-002").waitFor();
  await prepareHandoff(button);
  await page
    .getByLabel("Shift note (optional)")
    .fill("Check payer names before approval.");
  await button("Hand over to Operator 02").click();
  await button("Accept as Operator 02").click();
  await page.locator(".deferred-trigger").click();
  await button("Return now · DEP-001").click();
  await search("DEP-001");

  async function checkKeys(trigger) {
    await trigger.click({ trial: true });
    const panel = page.locator(".skip-context:visible");
    for (const key of ["Escape", "Tab", "Shift+Tab"]) {
      await trigger.press("Enter");
      await page.locator(".skip-context:focus").waitFor();
      await page.keyboard.press("PageDown");
      await page.waitForFunction(() => document.activeElement.scrollTop > 0);
      await page.keyboard.press(key);
      await panel.waitFor({ state: "hidden" });
      if (key === "Escape") {
        assert.ok(await trigger.evaluate((e) => document.activeElement === e));
      } else {
        assert.ok(
          await page.evaluate(() => {
            const active = document.activeElement;
            const el = active.closest(".ant-segmented-item") ?? active;
            const box = el.getBoundingClientRect();
            return (
              el !== document.body &&
              el.contains(
                document.elementFromPoint(
                  box.x + box.width / 2,
                  box.y + box.height / 2,
                ),
              )
            );
          }),
          key,
        );
      }
    }
  }
  const trigger = button("Skip details for DEP-001");
  await checkKeys(trigger);
  await page.locator(".live-trigger").click();
  await checkKeys(
    dialog.getByRole("button", { name: "Skip details for DEP-001" }),
  );
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  await page.locator(".proof input[type=file]").setInputFiles(emptyPdf);
  await button("Dismiss message").waitFor();
  for (const [width, height] of [
    [640, 360],
    [683, 384],
    [720, 450],
    [960, 540],
  ]) {
    await page.setViewportSize({ width, height });
    await page.locator(".handoff-context").waitFor();
    await trigger.focus();
    await page.getByLabel("Amount in USD").focus();
    const visible = await page.evaluate(() => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
      const amount = rect("#deposit-amount");
      const sheet = rect(".document-sheet");
      const bottom = rect(".desk-feedback").top;
      return (
        amount.top >= 2 &&
        amount.bottom + 2 <= bottom &&
        sheet.top >= 0 &&
        sheet.top + sheet.height * 0.8 <= bottom &&
        amount.right < sheet.left &&
        rect(".decision-bar").bottom <= innerHeight + 1 &&
        document.documentElement.scrollWidth <= innerWidth
      );
    });
    assert.ok(visible, "Amount, receipt total and decisions at " + width);
  }
});

test("Upload and drop warn about shared local files in both document views", async (t) => {
  const { page, button } = await desk(t);
  const notice = /Use sample files only.*this browser.*all demo accounts/;
  for (const selector of [".proof", ".document-dialog"]) {
    if (selector === ".document-dialog") await button("Expand document viewer").click();
    const view = page.locator(selector);
    const upload = view.getByRole("button", { name: "Upload", exact: true });
    const text = view.locator(".upload-notice");
    await text.waitFor();
    assert.match(await text.innerText(), notice);
    await upload.focus();
    const ids = await upload.getAttribute("aria-describedby");
    assert.ok(ids.split(" ").includes(await text.getAttribute("id")));
    const drag = await page.evaluateHandle(() => {
      const data = new DataTransfer();
      data.items.add(new File(["sample"], "sample.pdf", { type: "application/pdf" }));
      return data;
    });
    await view.locator(".document-frame").dispatchEvent("dragover", { dataTransfer: drag });
    const drop = view.locator(".document-drop");
    await drop.waitFor();
    assert.match(await drop.textContent(), notice);
    await view.locator(".document-frame").dispatchEvent("dragleave", { dataTransfer: drag });
    await drop.waitFor({ state: "hidden" });
    await drag.dispose();
  }
});

test("Reset amount keeps the external ID and needs no confirmation without a note", async (t) => {
  const { page, button, session } = await desk(t);
  const amount = page.getByLabel("Amount in USD");
  const external = page.getByLabel("External ID");
  await external.fill("DEMO-LOCAL");
  await amount.fill("2100");
  await amount.press("Tab");
  await button("Reset amount").press("Enter");
  assert.equal(await amount.inputValue(), "2,000.00");
  assert.ok(await amount.evaluate((el) => el === document.activeElement));
  assert.equal(await external.inputValue(), "DEMO-LOCAL");
  assert.equal((await session()).edits["DEP-001"].external, "DEMO-LOCAL");
  assert.equal(await page.getByRole("dialog").count(), 0);
});

test("Body, headings and help text keep their proportions with larger type", async (t) => {
  const { page, button } = await desk(t, { login: false });
  await button("Sign in").click();
  const checkLines = async (rows) => {
    for (const scale of [1, 1.25]) {
      await page.evaluate((size) => {
        document.documentElement.style.fontSize = size + "px";
      }, 16 * scale);
      for (const [selector, size, line] of rows) {
        const [font, height] = await page.locator(selector).first().evaluate((el) => {
          const s = getComputedStyle(el);
          return [parseFloat(s.fontSize), parseFloat(s.lineHeight)];
        });
        assert.ok(Math.abs(font - size * scale) < 0.1, selector + " font size");
        assert.ok(Math.abs(height - line * scale) < 0.1, selector + " line height");
      }
    }
  };
  await checkLines([["body", 14, 20], [".overlay-heading", 18, 24]]);
  await button("Start shift").click();
  await button("Approve").waitFor();
  await checkLines([
    [".panel-title", 16, 22], [".panel-value", 20, 28],
    [".caption", 14, 18], [".supporting-text", 12, 16], [".upload-notice", 13, 18],
  ]);
});

test("Expanded text spacing keeps receipt labels and correction actions inside their columns", async (t) => {
  const { page } = await desk(t);
  await page.addStyleTag({
    content: `
    * {line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}
    p {margin-bottom:2em!important}
  `,
  });
  const amount = page.getByLabel("Amount in USD");
  await amount.fill("99999999998.99");
  await amount.press("Tab");
  for (const width of [1366, 1024, 1280, 1440]) {
    await page.setViewportSize({ width, height: 768 });
    await page.waitForFunction(
      (w) => !!document.querySelector(".show-comments") === w < 1360,
      width,
    );
    const ok = await page.evaluate(() => {
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
      const fields = rect(".fields");
      const action = rect(".receipt-amount");
      return (
        action.right <= fields.right + 1 &&
        action.bottom <= rect(".correction-link").top + 1 &&
        rect(".reset-amount").bottom <= action.top + 1 &&
        [
          ...document.querySelectorAll(
            ".document-picker .ant-segmented-item-label, .receipt-amount, .client-tags button",
          ),
        ].every((e) => e.scrollWidth <= e.clientWidth + 1)
      );
    });
    assert.ok(ok, "Text spacing at " + width);
  }
});

test("Switching themes applies colors without transitions and restores hover afterwards", async (t) => {
  const { page, button } = await desk(t);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await button("Open operator menu").click();
  const theme = button("Theme");
  await theme.focus();
  await page.evaluate(() => {
    window.paletteTransitions = [];
    document.addEventListener("transitionstart", (event) => {
      if (event.propertyName.endsWith("color"))
        window.paletteTransitions.push(event.propertyName);
    });
  });
  for (const color of ["dark", "light"]) {
    await theme.press("Enter");
    await page
      .locator("html[data-theme=" + color + "]:not([data-switching-theme])")
      .waitFor();
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    assert.deepEqual(await page.evaluate(() => window.paletteTransitions), []);
  }
  await page.keyboard.press("Escape");
  await button("Approve").hover();
  await page.waitForFunction(() =>
    window.paletteTransitions.includes("background-color"),
  );
});
