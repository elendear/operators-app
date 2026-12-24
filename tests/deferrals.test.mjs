import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkFile, maxMB } from "../src/attachments.ts";
import {
  currentDecision,
  latestReturn,
  shiftTotals,
  shiftStartedAt,
  operatorName,
  sendHandoff,
  acceptHandoff,
  recallHandoff,
  ticketKey,
  deferredRequests,
  deposits,
  catalog,
  incoming,
  received,
  receiveNext,
  setIntake,
  advanceQueue,
  arrivalInterval,
  fresh,
  unopened,
  beginWork,
  leaveWork,
  readSession,
  needsUploadReview,
  logEvent,
  requestDetails,
  editRequest,
  saveCorrection,
  reviewPayment,
  searchRequests,
  recordDecision,
  returnRequests,
  undoDecision,
} from "../src/data.ts";

const start = Date.parse("2026-01-01T23:59:30Z");
const minute = 60_000;
const [a, b] = deposits;

test("Only starting work opens intake and applies the operator's payment priority", () => {
  const preview = unopened();
  assert.equal(preview.nextArrival, undefined);
  assert.deepEqual(preview.events, []);
  const s = beginWork(preview, "Operator 03", "Card payment", false, start);
  assert.equal(shiftStartedAt(s), start);
  assert.equal(
    s.events.find((e) => e.title === "Shift started").actor,
    "Operator 03",
  );
  assert.equal(operatorName(s), "Operator 03");
  assert.deepEqual(s.queue, [b.id, deposits[3].id, a.id, deposits[2].id]);
  assert.equal(s.nextArrival, undefined);
  assert.equal(beginWork(s, "Operator 01", "Queue order", true, start + 1), s);
});

test("Signing out pauses work, while returns and arrivals keep their deadlines", () => {
  const s = beginWork(unopened(), "Operator 02", "Queue order", true, start);
  const away = leaveWork(skip(s, a, 1), "Sign out", start + 5000);
  assert.equal(away.nextArrival, start + arrivalInterval);
  assert.equal(leaveWork(away, "Sign out", start + 6000), away);
  const now = start + 100000;
  assert.equal(beginWork(away, "Operator 01", "Queue order", true, now), away);
  const resumed = beginWork(away, "Operator 02", "Queue order", false, now);
  assert.equal(resumed.pausedMs, 95000);
  assert.equal(resumed.activitySince, start + 95000);
  assert.deepEqual(resumed.queue.slice(-2), [a.id, "DEP-005"]);
  assert.equal(
    resumed.events.filter((e) => e.title === "Shift started").length,
    1,
  );
  assert.equal(
    resumed.events.filter((e) => e.title === "Returned to queue").length,
    1,
  );
});

test("An ended shift retains evidence, but starts a separate timer and decision count", () => {
  const s = beginWork(unopened(), "Operator 03", "Queue order", true, start);
  const reviewed = recordDecision(s, a, { outcome: "Approved" }, start + 1);
  const ended = leaveWork(reviewed, "End shift", start + 1000);
  assert.equal(shiftTotals(ended).total, a.amount);
  assert.equal(ended.endedAt, start + 1000);
  const next = beginWork(
    ended,
    "Operator 02",
    "Queue order",
    true,
    start + 3000,
  );
  assert.equal(next.startedAt, start);
  assert.equal(shiftStartedAt(next), start + 3000);
  assert.equal(next.decisions[0].operator, "Operator 03");
  assert.equal(shiftTotals(next).total, 0);
  assert.equal(undoDecision(next, a.id), next);
  const sent = sendHandoff(next, "Operator 01", "", {}, start + 5000);
  const received = acceptHandoff(sent, start + 6000);
  assert.equal(operatorName(received), "Operator 01");
  assert.equal(shiftStartedAt(received), start + 6000);
});

test("handoff snapshots open work only, preserves deadlines, and starts separate operator totals", () => {
  const s = {
    ...fresh(),
    startedAt: start,
    nextArrival: start + arrivalInterval,
    pausedMs: 5000,
  };
  const skipped = skip(s, a, 1);
  const done = recordDecision(
    skipped,
    b,
    { outcome: "Approved" },
    start + 6000,
  );
  const c = deposits[2];
  const edited = editRequest(done, c, { amount: 1240, external: "LOCAL" });
  const pending = sendHandoff(
    edited,
    "Operator 02",
    " Verify ",
    { [c.id]: " Check file ", [b.id]: "closed" },
    start + 10000,
  );
  const h = pending.pendingHandoff;
  assert.deepEqual(
    h.items.map((item) => item.id),
    [c.id, deposits[3].id, a.id],
  );
  assert.equal(h.items[0].nextStep, "Check file");
  assert.equal(h.items[0].amount, 1240);
  assert.equal(h.items[2].returnAt, new Date(start + minute).toISOString());
  assert.equal(h.items[2].comment, "Check again");
  assert.equal(h.workMs, 5000);
  assert.equal(h.note, "Verify");
  assert.deepEqual(h.totals, { approved: 1, declined: 0, total: b.amount });
  const at = start + 100000;
  assert.equal(sendHandoff(pending, "Operator 03", "", {}, at), pending);
  assert.equal(
    recordDecision(pending, c, { outcome: "Approved" }, at),
    pending,
  );
  assert.equal(editRequest(pending, c, { amount: 22 }), pending);
  const next = acceptHandoff(JSON.parse(JSON.stringify(pending)), at);
  assert.equal(acceptHandoff(next, at), next);
  assert.equal(recallHandoff(next, at), next);
  assert.deepEqual(next.queue, [...done.queue, a.id, "DEP-005"]);
  assert.equal(
    next.events.filter((e) => e.title === "Returned to queue").length,
    1,
  );
  assert.equal(next.startedAt, start);
  assert.equal(shiftStartedAt(next), at);
  assert.equal(operatorName(next), "Operator 02");
  assert.equal(next.pausedMs, 0);
  assert.equal(requestDetails(next, c).external, "LOCAL");
  assert.equal(undoDecision(next, b.id), next);
  assert.notEqual(ticketKey(next, c.id), ticketKey(s, c.id));
  assert.deepEqual(shiftTotals(next), { approved: 0, declined: 0, total: 0 });
  const approved = recordDecision(next, c, { outcome: "Approved" }, at + 1);
  assert.equal(approved.decisions.at(-1).operator, "Operator 02");
  assert.equal(shiftTotals(approved).total, 1240);
  const back = acceptHandoff(
    sendHandoff(approved, "Operator 01", "", {}, at + 2),
    at + 3,
  );
  assert.equal(shiftTotals(back).total, 0);
  assert.equal(back.handoffs[0].items.at(-1).returnAt, h.items[2].returnAt);
  assert.equal(back.handoffs[1].totals.total, 1240);
  assert.equal(ticketKey(back, c.id), ticketKey(s, c.id));
});

test("handoff recall excludes waiting time and supports a skipped-only queue", () => {
  const s = {
    ...fresh(),
    queue: [a.id],
    startedAt: start,
    activitySince: start,
    nextArrival: undefined,
  };
  for (const name of ["Operator 01", "Unknown"])
    assert.equal(sendHandoff(s, name, "", {}, start), s);
  const closed = recordDecision(s, a, { outcome: "Approved" }, start);
  assert.equal(sendHandoff(closed, "Operator 03", "", {}, start), closed);
  const pending = sendHandoff(
    skip(s, a, 2),
    "Operator 03",
    "",
    {},
    start + 1000,
  );
  assert.equal(pending.pendingHandoff.items.length, 1);
  const resumed = recallHandoff(pending, start + minute);
  assert.equal(resumed.pausedMs, minute - 1000);
  assert.equal(resumed.activitySince, start + minute - 1000);
  assert.equal(operatorName(resumed), "Operator 01");
  assert.equal(acceptHandoff(resumed, start + minute), resumed);
  assert.deepEqual(advanceQueue(resumed, start + 2 * minute).queue, [a.id]);
});
const skip = (session, item, minutes) =>
  recordDecision(
    session,
    item,
    {
      outcome: "Skipped",
      reason: "Technical issue",
      minutes,
      comment: "Check again",
    },
    start,
  );

test("intake replays missed arrivals and returns in deadline order exactly once", () => {
  const s = skip({ ...fresh(), nextArrival: start + arrivalInterval }, a, 2);
  assert.deepEqual(searchRequests(s, "DEP-005"), []);
  assert.equal(advanceQueue(s, start + arrivalInterval - 1), s);
  const wake = start + 3 * minute + 5000;
  const due = advanceQueue(JSON.parse(JSON.stringify(s)), wake);
  assert.deepEqual(due.queue, [...s.queue, "DEP-005", a.id, "DEP-006"]);
  assert.equal(due.decisions[0].returnedAt, new Date(wake).toISOString());
  assert.equal(
    due.events.find((e) => e.title === "Returned to queue").at,
    wake,
  );
  assert.equal(advanceQueue(due, wake), due);
  assert.equal(
    due.events.filter((e) => e.title === "Returned to queue").length,
    1,
  );
  assert.equal(
    searchRequests(due, "REF-005")[0].item.client,
    incoming[0].client,
  );
  assert.equal(received(due).length, 6);
});

test("legacy skip labels migrate without rewriting notes or prior ticket amounts", (t) => {
  const legacy = {
    ...fresh(),
    arrivals: [start],
    queue: [...fresh().queue, incoming[0].id],
    events: [
      { group: "Decisions", title: "Deferred", detail: "Deferred by request" },
      {
        group: "Decisions",
        title: "Decision undone",
        detail: "Deferred → Pending",
      },
      { group: "Comments", title: "Comment added", detail: "Deferred" },
    ],
  };
  const old = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (old) Object.defineProperty(globalThis, "localStorage", old);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) =>
        key.endsWith(".preferences") ? null : JSON.stringify(legacy),
    },
  });
  const restored = readSession(false);
  assert.equal(restored.events[0].title, "Skipped");
  assert.equal(restored.events[0].detail, "Deferred by request");
  assert.equal(restored.events[1].detail, "Skipped → Pending");
  assert.equal(restored.events[2].detail, "Deferred");
  assert.equal(requestDetails(restored, incoming[0]).amount, 740);
});

test("paused intake accepts manual requests and stops at the last unique receipt", () => {
  const paused = setIntake(fresh(), false, start);
  assert.equal(advanceQueue(paused, start + 60 * minute), paused);
  const manual = receiveNext(paused, start + minute);
  assert.equal(manual.queue.at(-1), incoming[0].id);
  assert.equal(manual.nextArrival, undefined);
  const resumed = setIntake(manual, true, start + 2 * minute);
  const done = advanceQueue(resumed, start + 60 * minute);
  assert.deepEqual(
    done.queue,
    catalog.map((item) => item.id),
  );
  assert.equal(new Set(done.queue).size, catalog.length);
  assert.equal(done.nextArrival, undefined);
  assert.equal(receiveNext(done, start + 61 * minute), done);
});

test("a deferral survives serialization and returns exactly once at the deadline", () => {
  const session = JSON.parse(JSON.stringify(skip(fresh(), a, 5)));
  const deadline = start + 5 * minute;
  assert.equal(
    currentDecision(session, a.id).returnAt,
    new Date(deadline).toISOString(),
  );
  assert(!session.queue.includes(a.id));
  assert.equal(returnRequests(session, deadline - 1), session);
  const due = returnRequests(session, deadline);
  assert.deepEqual(due.queue, [...session.queue, a.id]);
  assert.equal(due.decisions[0].returnedAt, new Date(deadline).toISOString());
  assert.equal(currentDecision(due, a.id), undefined);
  assert.equal(returnRequests(due, deadline + minute), due);
});

test("overdue requests rejoin in deadline order without interrupting the open request", () => {
  const session = skip(skip(fresh(), a, 30), b, 5);
  const due = returnRequests(session, start + 40 * minute);
  assert.deepEqual(due.queue, [...session.queue, b.id, a.id]);
  assert.deepEqual(deferredRequests(due), []);
});

test("returning one request early preserves its history and other timers", () => {
  const session = skip(skip(fresh(), a, 15), b, 5);
  const early = returnRequests(
    session,
    start + minute,
    deferredRequests(session)[1],
  );
  assert.deepEqual(early.queue, [...session.queue, a.id]);
  assert.equal(early.decisions[0].comment, "Check again");
  assert.equal(
    early.decisions[0].returnedAt,
    new Date(start + minute).toISOString(),
  );
  assert.deepEqual(
    deferredRequests(early).map((item) => item.id),
    [b.id],
  );
  assert.deepEqual(returnRequests(early, start + 20 * minute).queue, [
    ...early.queue,
    b.id,
  ]);
});

test("undo cancels a pending deferral and never duplicates an already returned request", () => {
  const initial = fresh();
  const session = skip(initial, a, 1);
  const restored = undoDecision(session, a.id);
  assert.deepEqual(returnRequests(restored, start + minute), initial);
  assert.deepEqual(
    undoDecision(returnRequests(session, start + minute), a.id),
    initial,
  );
});

test("the last request can be deferred again, edited and approved with separate records", () => {
  let session = skip({ ...fresh(), queue: [a.id] }, a, 1);
  assert.deepEqual(session.queue, []);
  session = returnRequests(session, start + minute);
  session.edits[a.id] = {
    amount: 123,
    provider: "PayPal",
    date: a.paymentDate,
    external: "edited",
  };
  session = recordDecision(
    session,
    a,
    {
      outcome: "Skipped",
      reason: "Additional review needed",
      minutes: 5,
    },
    start + minute,
  );
  session = returnRequests(session, start + 6 * minute);
  session = recordDecision(
    session,
    a,
    { outcome: "Approved" },
    start + 7 * minute,
  );
  assert.deepEqual(
    session.decisions.map((item) => item.outcome),
    ["Skipped", "Skipped", "Approved"],
  );
  assert.equal(session.decisions[0].snapshot.amount, a.amount);
  assert.equal(session.decisions[0].snapshot.provider, a.provider);
  assert.equal(session.decisions[1].snapshot.provider, "PayPal");
  assert.equal(session.decisions[1].snapshot.amount, 123);
  assert.equal(currentDecision(session, a.id).outcome, "Approved");
  assert.equal(currentDecision(undoDecision(session, a.id), a.id), undefined);
});

test("each correction keeps its own explanation across Skip, return and reset", () => {
  let s = editRequest({ ...fresh(), queue: [a.id] }, a, { amount: 1900 });
  const first = { reason: "Fee adjustment", comment: "  Fee verified  " };
  assert.equal(saveCorrection(s, a, 1900, { comment: "  " }, start), s);
  assert.equal(saveCorrection(s, b, b.amount, first, start), s);
  assert.equal(saveCorrection(s, a, 1800, first, start), s);
  s = saveCorrection(s, a, 1900, first, start);
  assert.equal(saveCorrection(s, a, 1900, first, start), s);
  s = editRequest(s, a, { external: "REF-001", amount: 1900 });
  s = returnRequests(skip(s, a, 1), start + minute);
  s = JSON.parse(JSON.stringify(s));
  assert.equal(requestDetails(s, a).correction.comment, "Fee verified");
  s = editRequest(s, a, { amount: 1925 });
  assert.equal(requestDetails(s, a).correction.reason, undefined);
  s = saveCorrection(s, a, 1925, { comment: "Rechecked" }, start + minute);
  s = recordDecision(s, a, { outcome: "Approved" }, start + 2 * minute);
  const [skipped, approved] = s.decisions;
  assert.equal(skipped.reason, "Technical issue");
  assert.equal(skipped.comment, "Check again");
  assert.equal(skipped.snapshot.correction.reason, first.reason);
  assert.equal(skipped.snapshot.correction.comment, "Fee verified");
  assert.equal(approved.snapshot.correction.previous, 1900);
  assert.equal(approved.snapshot.correction.comment, "Rechecked");
  s = editRequest(undoDecision(s, a.id), a, { amount: a.amount });
  assert.equal(requestDetails(s, a).correction, undefined);
  assert.deepEqual(
    s.events
      .filter((e) => e.correction)
      .map(({ correction: c }) => [c.requested, c.corrected, c.comment]),
    [
      [2000, 1900, "Fee verified"],
      [2000, 1925, "Rechecked"],
    ],
  );
});

test("invalid delays and stale submissions cannot remove a request", () => {
  const session = fresh();
  for (const delay of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER]) {
    assert.equal(skip(session, a, delay), session);
  }
  assert.equal(skip(session, b, 5), session);
  assert.equal(
    recordDecision(
      session,
      a,
      { outcome: "Skipped", minutes: 5, reason: " " },
      start,
    ),
    session,
  );
});

test("balance compares cents in both directions and keeps original flags after reset", () => {
  const details = requestDetails(fresh(), b);
  const review = (amount) => reviewPayment(b, { ...details, amount });
  assert.equal(review(900).amountWarning, "50.00 USD above receipt");
  assert.equal(review(849.99).amountWarning, "0.01 USD below receipt");
  assert.equal(review(850.01).balanceFlagged, true);
  assert.equal(review(b.amount).balanceFlagged, false);
  assert.deepEqual(review(b.amount).warnings, []);
  const flagged = reviewPayment(a, requestDetails(fresh(), a));
  assert.equal(flagged.difference, 0);
  assert.equal(flagged.balanceFlagged, true);
  assert.equal(flagged.payerMismatch, true);
  assert.equal(flagged.warnings.length, 2);
});

test("payer, original flag, provider and date can each trigger review independently", () => {
  const details = requestDetails(fresh(), b);
  for (const [source, entered] of [
    [{ ...b, referenceClient: a.client }, details],
    [{ ...b, balanceFlag: true }, details],
    [b, { ...details, provider: "PayPal" }],
    [b, { ...details, date: "2025-08-20" }],
  ]) {
    assert.equal(reviewPayment(source, entered).warnings.length, 1);
  }
});

test("approval history records the warnings at confirmation, without changing ordinary decisions", () => {
  const details = requestDetails(fresh(), b);
  const session = {
    ...fresh(),
    queue: [b.id],
    edits: { [b.id]: { ...details, amount: 900 } },
  };
  const approve = { outcome: "Approved", comment: "Checked" };
  const result = recordDecision(session, b, approve, start);
  const [entry] = result.decisions;
  assert.deepEqual(
    entry.reviewWarnings,
    reviewPayment(b, session.edits[b.id]).warnings,
  );
  assert.equal(entry.snapshot.amount, 900);
  assert.equal(entry.comment, "Checked");
  const restored = { ...undoDecision(result, b.id), edits: {} };
  assert.equal(
    recordDecision(restored, b, approve, start).decisions[0].reviewWarnings,
    undefined,
  );
  assert.equal(entry.reviewWarnings.length, 1);
  const deferred = skip(session, b, 5);
  assert.equal(deferred.decisions[0].reviewWarnings, undefined);
  assert.equal(deferred.decisions[0].outcome, "Skipped");
});

test("search finds the client and the separate receipt payer without changing the queue", () => {
  const session = fresh();
  assert.equal(
    searchRequests(session, " " + a.client.toUpperCase() + " ")[0].item.id,
    a.id,
  );
  const [payer] = searchRequests(session, a.referenceClient);
  assert.equal(payer.item.id, a.id);
  assert.deepEqual(payer.match, ["Payer", a.referenceClient]);
  assert.deepEqual(searchRequests(session, "unknown request"), []);
  assert.deepEqual(
    session.queue,
    deposits.map(({ id }) => id),
  );
});

test("search keeps pending queue order and links deferred requests to the saved payment", () => {
  const session = fresh();
  session.edits[a.id] = {
    ...requestDetails(session, a),
    provider: "Citi",
    external: "EXT-91",
  };
  const skipped = skip(session, a, 5);
  const [record] = searchRequests(skipped, "ext-91");
  assert.equal(record.decision.outcome, "Skipped");
  assert.equal(record.details.provider, "Citi");
  assert.deepEqual(
    searchRequests(skipped, a.provider).find(({ item }) => item.id === a.id)
      .match,
    ["Receipt provider", a.provider],
  );
  assert.deepEqual(
    searchRequests(skipped, "", true).map(({ item }) => item.id),
    skipped.queue,
  );
  assert.equal(searchRequests(skipped, a.id, true).length, 0);
});

test("each request has a viewable document and every PDF has its own preview", () => {
  const read = (file) =>
    readFileSync(new URL("../public/documents/" + file, import.meta.url));
  for (const { id, documents } of catalog) {
    assert.ok(documents.length, id);
    for (const { file, preview } of documents) {
      if (file.endsWith(".pdf")) {
        assert.equal(read(file).toString("ascii", 0, 5), "%PDF-", file);
        assert.equal(preview, file.replace(/\.pdf$/, ".png"));
      }
      const image = preview ?? file;
      assert.equal(
        read(image).toString("hex", 0, 8),
        "89504e470d0a1a0a",
        image,
      );
    }
  }
});

test("uploads match the extension and preserve the original bytes with a safe MIME type", async () => {
  for (const [name, type] of [
    ["statement-001.pdf", "application/pdf"],
    ["receipt-001.png", "image/png"],
  ]) {
    const bytes = readFileSync(
      new URL("../public/documents/" + name, import.meta.url),
    );
    const file = await checkFile(
      new File([bytes], name.toUpperCase(), { type: "text/html" }),
    );
    assert.equal(file.type, type);
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), bytes);
  }
  const jpg = new Uint8Array([255, 216, 255, 1]);
  assert.equal(
    (await checkFile(new File([jpg], "camera.jpeg"))).type,
    "image/jpeg",
  );
  assert.equal(
    (await checkFile(new File(["RIFF1234WEBP"], "shot.webp"))).type,
    "image/webp",
  );
  await assert.rejects(checkFile(new File([jpg], "fake.pdf")), /valid/);
  await assert.rejects(checkFile(new File(["%PDF-"], "file.html")), /valid/);
  await assert.rejects(checkFile(new File(["<svg>"], "file.png")), /valid/);
});

test("empty and oversized files are rejected before decoding", async () => {
  await assert.rejects(checkFile(new File([], "empty.pdf")), /empty/);
  await assert.rejects(checkFile({ size: maxMB * 1024 * 1024 + 1 }), /MB/);
});

test("Only a missing key creates a new shift when reading browser storage", (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else delete globalThis.localStorage;
  });
  const storage = { getItem: () => null };
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: storage,
  });
  assert.deepEqual(readSession().queue, fresh().queue);
  for (const value of [
    "",
    "null",
    "{",
    JSON.stringify({ ...fresh(), events: {} }),
  ]) {
    storage.getItem = () => value;
    assert.equal(readSession(), undefined);
    assert.equal(readSession(false), undefined);
  }
  storage.getItem = () => {
    throw new Error("blocked");
  };
  assert.equal(readSession(), undefined);
});

test("Restoration rejects impossible queues and malformed nested records without losing valid skips", (t) => {
  const prior = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  t.after(() => {
    if (prior) Object.defineProperty(globalThis, "localStorage", prior);
    else delete globalThis.localStorage;
  });
  let saved = fresh();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (key) =>
        key.endsWith(".preferences") ? null : JSON.stringify(saved),
    },
  });
  const s = fresh();
  const fields = requestDetails(s, a);
  const done = recordDecision(s, a, { outcome: "Approved" }, start);
  const waiting = skip(s, a, 1);
  for (const corrupt of [
    { ...s, queue: [a.id, a.id, ...s.queue.slice(2)] },
    { ...s, queue: [incoming[0].id, ...s.queue.slice(1)] },
    { ...s, queue: s.queue.slice(1) },
    { ...done, queue: s.queue },
    { ...done, decisions: [...done.decisions, ...done.decisions] },
    { ...waiting, queue: s.queue },
    {
      ...waiting,
      decisions: [{ ...waiting.decisions[0], returnAt: "invalid" }],
    },
    { ...s, edits: { [a.id]: { ...fields, external: undefined } } },
    { ...s, edits: { [a.id]: { ...fields, amount: -1 } } },
    { ...s, notes: { [a.id]: [null] } },
    {
      ...s,
      notes: {
        [a.id]: [{ ...a.comments[0], doc: { type: "doc", content: [null] } }],
      },
    },
    {
      ...done,
      decisions: [
        { ...done.decisions[0], snapshot: { ...fields, external: null } },
      ],
    },
  ]) {
    saved = corrupt;
    assert.equal(readSession(false), undefined);
    assert.equal(readSession(), undefined);
  }
  const returned = returnRequests(waiting, start + minute);
  saved = recordDecision(
    { ...returned, queue: s.queue },
    a,
    { outcome: "Skipped", reason: "Other", minutes: 5 },
    start + minute * 2,
  );
  assert.equal(readSession(false).decisions.length, 2);
  saved = { ...s, events: undefined, arrivals: undefined };
  assert.deepEqual(readSession(false).queue, s.queue);
});

test("Only a successful retry or explicit approval resolves a failed upload for that request", () => {
  const event = {
    at: start,
    actor: "Operator 01",
    id: a.id,
    group: "Documents",
  };
  const failed = logEvent(fresh(), { ...event, title: "Upload failed" });
  const later = logEvent(failed, {
    ...event,
    title: "File uploaded",
    id: b.id,
  });
  assert.ok(needsUploadReview(later, a.id));
  assert.equal(recordDecision(later, a, { outcome: "Approved" }, start), later);
  const done = recordDecision(
    later,
    a,
    { outcome: "Approved", basis: { kind: "original" } },
    start,
  );
  assert.equal(done.decisions.length, 1);
  assert.ok(needsUploadReview(undoDecision(done, a.id), a.id));
  const retried = logEvent(later, { ...event, title: "File uploaded" });
  assert.equal(needsUploadReview(retried, a.id), false);
});

test("An oversized correction comment cannot create a partial history entry", () => {
  const changed = editRequest(fresh(), a, { amount: a.amount + 10 });
  const result = saveCorrection(
    changed,
    a,
    a.amount + 10,
    {
      reason: "Other",
      comment: "a".repeat(501),
    },
    start,
  );
  assert.equal(result, changed);
});

test("General flags changes and references only for another received request at this provider", () => {
  let s = fresh();
  const details = { ...requestDetails(s, b), external: "ABC" };
  assert.equal(reviewPayment(b, details, s).generalFlagged, false);
  assert.equal(
    reviewPayment(b, { ...details, date: "2025-08-01" }, s).generalFlagged,
    true,
  );
  assert.equal(
    reviewPayment(b, { ...details, provider: "HSBC" }, s).generalFlagged,
    true,
  );
  assert.equal(reviewPayment(a, requestDetails(s, a), s).generalFlagged, true);
  s = editRequest(s, a, { external: " ABC " });
  assert.deepEqual(reviewPayment(b, details, s).matches, []);
  s = editRequest(s, a, { provider: b.provider });
  s.edits[incoming[0].id] = details;
  assert.deepEqual(
    reviewPayment(b, details, s).matches.map((m) => m.label),
    [a.id + " · Pending"],
  );
  s = recordDecision(s, a, { outcome: "Approved" }, start);
  s = editRequest(s, b, details);
  assert.deepEqual(
    reviewPayment(b, { ...details, external: " " }, s).matches,
    [],
  );
  const report = reviewPayment(b, details, s);
  assert.deepEqual(
    report.matches.map((m) => m.label),
    [a.id + " · Approved"],
  );
  assert.ok(report.generalFlagged);
  assert.equal(report.balanceFlagged, false);
  s = recordDecision(s, b, { outcome: "Approved" }, start + minute);
  assert.deepEqual(s.decisions.at(-1).reviewWarnings, report.warnings);
});

test("Approval evidence must match the selected file and be verified", () => {
  const s = fresh();
  const documents = {
    selected: "first",
    page: 2,
    files: [{ id: "first", name: "file.pdf" }],
  };
  const basis = { kind: "attachment", id: "first", verified: true };
  const approve = (patch) =>
    recordDecision(
      s,
      a,
      { outcome: "Approved", basis: { ...basis, ...patch } },
      start,
      documents,
    );
  assert.equal(approve({ id: "other" }), s);
  assert.equal(approve({ verified: false }), s);
  assert.deepEqual(approve({}).decisions[0].basis, basis);
});

test("Only the latest completed skip describes a return, and undo reverses approved totals", () => {
  let s = skip(fresh(), a, 5);
  assert.equal(latestReturn(s, a.id), undefined);
  s = returnRequests(s, start + minute, s.decisions[0]);
  assert.equal(latestReturn(s, a.id).returnMode, "early");
  s = { ...s, queue: [a.id, ...s.queue.slice(0, -1)] };
  s = returnRequests(skip(s, a, 3), start + 4 * minute);
  assert.equal(latestReturn(s, a.id).returnMode, "timer");
  s = editRequest(s, b, { amount: 750.35 });
  s = recordDecision(s, b, { outcome: "Approved" }, start + 5 * minute);
  assert.deepEqual(shiftTotals(s), { approved: 1, declined: 0, total: 750.35 });
  assert.deepEqual(shiftTotals(undoDecision(s, b.id)), {
    approved: 0,
    declined: 0,
    total: 0,
  });
});
