export const paymentGroups = [
  { method: "Bank transfer", providers: ["HSBC", "Citi"] },
  { method: "Card payment", providers: ["Visa", "Mastercard"] },
  { method: "Digital wallet", providers: ["PayPal", "Apple Pay"] },
] as const;

export type Provider = (typeof paymentGroups)[number]["providers"][number];

export function paymentMethod(provider: Provider) {
  return paymentGroups.find((group) =>
    group.providers.some((name) => name === provider),
  )!.method;
}

interface PreviousDeposit {
  id: string;
  date: string;
  amount: number;
  provider: Provider;
  status: "Completed" | "Declined";
}
export interface ClientDocument {
  label: "Receipt" | "Statement";
  file: string;
  // PDF previews are rendered from the single-page fixtures at their original aspect ratio.
  preview?: string;
  thumbnail?: string;
}
export interface Deposit {
  documents: [ClientDocument, ...ClientDocument[]];
  referenceClient: string;
  receiptId: string;
  paymentDate: string;
  previous: PreviousDeposit[];
  comments: Note[];
  id: string;
  client: string;
  customerId: string;
  provider: Provider;
  account: string;
  trading: string;
  // The source document amount is immutable. A request can arrive with a different value.
  amount: number;
  requestedAmount?: number;
  time: string;
  reference: string;
  balanceFlag: boolean;
}

export const deposits: Deposit[] = [
  {
    id: "DEP-001",
    documents: [
      {
        label: "Receipt",
        file: "receipt-001.png",
        thumbnail: "receipt-001.webp",
      },
      {
        label: "Statement",
        file: "statement-001.pdf",
        preview: "statement-001.png",
      },
    ],
    client: "Ayu Lestari",
    referenceClient: "Rina Saputri",
    receiptId: "REF-001",
    paymentDate: "2025-08-23",
    previous: [
      {
        id: "DEP-109",
        date: "02.07.2025",
        amount: 1500,
        provider: "HSBC",
        status: "Completed",
      },
      {
        id: "DEP-108",
        date: "23.04.2025",
        amount: 2000,
        provider: "Visa",
        status: "Completed",
      },
      {
        id: "DEP-107",
        date: "18.03.2025",
        amount: 1500,
        provider: "HSBC",
        status: "Declined",
      },
      {
        id: "DEP-106",
        date: "08.02.2025",
        amount: 1000,
        provider: "Citi",
        status: "Completed",
      },
    ],
    comments: [
      {
        author: "Operator 02",
        at: "2025-08-23T13:49:00",
        private: true,
        text: "The payer’s name differs from the client’s name. Check the payment reference before approval.",
      },
      {
        author: "Operator 03",
        at: "2025-08-23T13:45:00",
        private: false,
        text: "Balance check flagged this transfer. Sent the receipt to @operator02.",
      },
    ],
    customerId: "DEMO-001",
    provider: "HSBC",
    account: "PAY-001",
    trading: "TRD-001",
    amount: 2000,
    time: "13:43",
    reference: "Deposit 001",
    balanceFlag: true,
  },
  {
    id: "DEP-002",
    documents: [
      { label: "Receipt", file: "receipt-002.pdf", preview: "receipt-002.png" },
    ],
    client: "Faris Hakim",
    referenceClient: "Faris Hakim",
    receiptId: "REF-002",
    paymentDate: "2025-08-22",
    previous: [
      {
        id: "DEP-105",
        date: "12.08.2025",
        amount: 450,
        provider: "Mastercard",
        status: "Completed",
      },
      {
        id: "DEP-104",
        date: "19.06.2025",
        amount: 725,
        provider: "Apple Pay",
        status: "Completed",
      },
      {
        id: "DEP-103",
        date: "14.05.2025",
        amount: 300,
        provider: "Visa",
        status: "Completed",
      },
    ],
    comments: [
      {
        author: "Operator 04",
        at: "2025-08-23T13:48:00",
        private: false,
        text: "The card issuer confirmed the 850 USD payment on 22 August. Use the date on the receipt.",
      },
    ],
    customerId: "DEMO-002",
    provider: "Visa",
    account: "PAY-002",
    trading: "TRD-002",
    amount: 850,
    time: "13:46",
    reference: "Account funding",
    balanceFlag: false,
  },
  {
    id: "DEP-003",
    documents: [
      { label: "Receipt", file: "receipt-003.pdf", preview: "receipt-003.png" },
    ],
    client: "Dimas Pratama",
    referenceClient: "Dimas Pratama",
    receiptId: "REF-003",
    paymentDate: "2025-08-23",
    previous: [
      {
        id: "DEP-102",
        date: "18.08.2025",
        amount: 1250,
        provider: "PayPal",
        status: "Declined",
      },
      {
        id: "DEP-101",
        date: "31.05.2025",
        amount: 910,
        provider: "Citi",
        status: "Completed",
      },
    ],
    comments: [
      {
        author: "Operator 05",
        at: "2025-08-23T13:50:00",
        private: true,
        text: "Checked against DEP-102. The amount is the same, but the payment reference has changed.",
      },
      {
        author: "Operator 06",
        at: "2025-08-23T13:49:00",
        private: false,
        text: "Client uploaded a new PayPal receipt for this transfer.",
      },
    ],
    customerId: "DEMO-003",
    provider: "PayPal",
    account: "PAY-003",
    trading: "TRD-003",
    amount: 1250,
    time: "13:49",
    reference: "Savings transfer",
    balanceFlag: false,
  },
  {
    id: "DEP-004",
    documents: [
      {
        label: "Statement",
        file: "statement-004.pdf",
        preview: "statement-004.png",
      },
    ],
    client: "Nur Aisyah",
    referenceClient: "Nur Aisyah",
    receiptId: "REF-004",
    paymentDate: "2025-08-21",
    previous: [
      {
        id: "DEP-100",
        date: "27.07.2025",
        amount: 250,
        provider: "Mastercard",
        status: "Completed",
      },
    ],
    comments: [
      {
        author: "Operator 07",
        at: "2025-08-23T13:53:00",
        private: true,
        text: "Please reconcile the 600 USD payment against the 21 August statement. The balance check is still pending.",
      },
    ],
    customerId: "DEMO-004",
    provider: "Mastercard",
    account: "PAY-004",
    trading: "TRD-004",
    amount: 600,
    time: "13:52",
    reference: "Trading deposit",
    balanceFlag: true,
  },
];
// Scheduled requests are not searchable or exportable before they arrive.
const intake: [string, Provider, number, string, string, boolean, string?][] = [
  ["Nadia Rahman", "Citi", 740, "13:51", "Margin deposit", false],
  [
    "Bima Santoso",
    "PayPal",
    325,
    "13:46",
    "Account funding",
    false,
    "Arif Santoso",
  ],
  ["Mei Ling Tan", "Visa", 1640, "13:48", "Trading balance", true],
  ["Rizky Wijaya", "HSBC", 980, "13:52", "Account funding", false],
  [
    "Siti Aminah",
    "Apple Pay",
    460,
    "13:50",
    "Balance top-up",
    true,
    "Hana Aminah",
  ],
  ["Hafiz Ismail", "Mastercard", 1200, "13:47", "Deposit", false],
];
export const incoming = intake.map<Deposit>(
  ([client, provider, amount, time, reference, balanceFlag, payer], i) => {
    const code = String(i + 5).padStart(3, "0");
    return {
      id: "DEP-" + code,
      client,
      provider,
      amount,
      requestedAmount: code === "005" ? 700 : undefined,
      time,
      reference,
      balanceFlag,
      referenceClient: payer ?? client,
      paymentDate: "2025-08-23",
      receiptId: "REF-" + code,
      customerId: "DEMO-" + code,
      account: "PAY-" + code,
      trading: "TRD-" + code,
      documents: [
        {
          label: "Receipt",
          file: "receipt-" + code + ".pdf",
          preview: "receipt-" + code + ".png",
        },
      ],
      comments: [],
      previous:
        i === 1 || i === 4
          ? []
          : [
              {
                id: "DEP-" + String(99 - i).padStart(3, "0"),
                date: [
                  "16.08.2025",
                  "",
                  "07.08.2025",
                  "26.07.2025",
                  "",
                  "12.08.2025",
                ][i],
                amount: [500, 0, 1640, 750, 0, 900][i],
                provider,
                status: i === 2 ? "Declined" : "Completed",
              },
            ],
    };
  },
);
export const catalog = [...deposits, ...incoming];
export const shiftOperators = ["Operator 01", "Operator 02", "Operator 03"];
export const currentOperator = shiftOperators[0];

export function operatorName(s: Session) {
  return s.period?.operator ?? s.handoffs?.at(-1)?.to ?? currentOperator;
}

export function shiftStartedAt(s: Session) {
  return s.period?.start ?? s.handoffs?.at(-1)?.acceptedAt ?? s.startedAt;
}

function firstDecision(s: Session) {
  return s.period?.decisionCount ?? s.handoffs?.at(-1)?.decisionCount ?? 0;
}

export function ticketKey(s: Session, id: string) {
  const operator = operatorName(s);
  return operator === currentOperator ? id : operator + ":" + id;
}

export type ApprovalBasis =
  | { kind: "original" }
  | { kind: "attachment"; id: string; verified: true };

export type DecisionInput = (
  | { outcome: "Approved"; basis?: ApprovalBasis }
  | { outcome: "Declined"; reason: string }
  | { outcome: "Skipped"; reason: string; minutes: number }
) & { comment?: string };

export type Outcome = DecisionInput["outcome"];

type DecisionRecord = {
  id: string;
  at: string;
  operator?: string;
  comment?: string;
  // A returned deposit can be edited again without changing the earlier entry.
  snapshot?: Details;
  reviewWarnings?: string[];
  documents?: DocumentSnapshot;
  basis?: ApprovalBasis;
};

// Keep references only. Removing an upload must also remove access from history.
export type DocumentSnapshot = {
  page?: number;
  selected: string;
  files: { id: string; name: string }[];
};

export type Deferral = DecisionRecord & {
  outcome: "Skipped";
  reason: string;
  minutes: number;
  returnAt: string;
  returnedAt?: string;
  returnMode?: "early" | "timer";
};

export type Decision =
  | Deferral
  | (DecisionRecord & { outcome: "Approved" | "Declined"; reason?: string });

export type Note = {
  doc?: import("@tiptap/core").JSONContent;
  id?: string;
  author: string;
  text: string;
  at: string;
  private: boolean;
};
export type CorrectionNote = {
  reason?: string;
  comment?: string;
};
export type AmountCorrection = CorrectionNote & {
  requested: number;
  previous: number;
  corrected: number;
};
export type Details = {
  provider: Provider;
  date: string;
  amount: number;
  readonly requestedAmount?: number;
  correction?: AmountCorrection;
  external: string;
};
export type PaymentEdit = Partial<
  Pick<Details, "amount" | "provider" | "date" | "external">
>;
export type EventGroup =
  | "Queue"
  | "Review"
  | "Documents"
  | "Comments"
  | "Decisions"
  | "Shift";
export type DeskEvent = {
  attachmentId?: string;
  noteId?: string;
  correction?: AmountCorrection;
  at: number;
  actor: string;
  id?: string;
  group: EventGroup;
  title: string;
  detail?: string;
};
export type HandoffItem = {
  id: string;
  amount: number;
  provider: Provider;
  returnAt?: string;
  reason?: string;
  comment?: string;
  warnings: string[];
  nextStep?: string;
  lastAction?: Pick<DeskEvent, "title" | "at" | "actor">;
};
export type Handoff = {
  from: string;
  to: string;
  sentAt: number;
  workMs: number;
  decisionCount: number;
  totals: ReturnType<typeof shiftTotals>;
  note: string;
  items: HandoffItem[];
};
export interface Session {
  access?: "new" | "working" | "away";
  handoffViewer?: string;
  period?: { operator: string; start: number; decisionCount: number };
  endedAt?: number;
  pendingHandoff?: Handoff;
  handoffs?: (Handoff & { acceptedAt: number })[];
  arrivals: number[];
  nextArrival?: number;
  events: DeskEvent[];
  tags?: Record<string, string[]>;
  queue: string[];
  decisions: Decision[];
  notes: Record<string, Note[]>;
  edits: Record<string, Details>;
  paused: boolean;
  startedAt: number;
  pausedAt?: number;
  pausedMs: number;
  activity: string;
  activitySince: number;
  tickets?: Record<string, string>;
  dark?: boolean;
  confirmDecision?: boolean;
}

// Keep notes, free text and decision snapshots from earlier demos isolated.
export const sessionKey = "clearing-desk.global-demo.v2";
export const preferencesKey = sessionKey + ".preferences";

export function saveSession({ dark, confirmDecision, ...state }: Session) {
  localStorage.setItem(sessionKey, JSON.stringify(state));
}

export function savePreferences({
  dark,
  confirmDecision,
}: Pick<Session, "dark" | "confirmDecision">) {
  localStorage.setItem(
    preferencesKey,
    JSON.stringify({ dark, confirmDecision }),
  );
}
export function requestDetails(s: Session, d: Deposit): Details {
  return (
    s.edits[d.id] ?? {
      provider: d.provider,
      date: d.paymentDate,
      amount: d.amount,
      external: "",
    }
  );
}

export function editRequest(
  s: Session,
  d: Deposit,
  patch: PaymentEdit,
): Session {
  if (s.pendingHandoff || s.queue[0] !== d.id) return s;
  const before = requestDetails(s, d);
  const next = { ...before, ...patch };
  if (next.amount !== before.amount) {
    const requested = before.requestedAmount ?? d.amount;
    // Explanations belong to one change, even if a later edit repeats a value.
    next.correction =
      next.amount === requested
        ? undefined
        : { requested, previous: before.amount, corrected: next.amount };
  }
  return { ...s, edits: { ...s.edits, [d.id]: next } };
}

export const correctionCommentLimit = 500;

export function saveCorrection(
  s: Session,
  d: Deposit,
  amount: number,
  note: CorrectionNote,
  at: number,
): Session {
  const details = requestDetails(s, d);
  const requested = details.requestedAmount ?? d.amount;
  const reason = note.reason?.trim() || undefined;
  const comment = note.comment?.trim() || undefined;
  const prior = details.correction;
  if (
    s.pendingHandoff ||
    s.queue[0] !== d.id ||
    amount !== details.amount ||
    amount === requested ||
    (note.comment?.length ?? 0) > correctionCommentLimit ||
    (!reason && !comment) ||
    (prior?.reason === reason && prior?.comment === comment)
  )
    return s;
  const correction: AmountCorrection = {
    requested,
    previous: prior?.previous ?? requested,
    corrected: amount,
    reason,
    comment,
  };
  return logEvent(
    { ...s, edits: { ...s.edits, [d.id]: { ...details, correction } } },
    {
      id: d.id,
      actor: operatorName(s),
      at,
      group: "Review",
      title:
        prior?.reason || prior?.comment
          ? "Amount correction details updated"
          : "Amount correction details added",
      correction,
    },
  );
}

function matchingReferences(s: Session, d: Deposit, details: Details) {
  const reference = details.external.trim();
  if (!reference) return [];
  return received(s).flatMap((other) => {
    if (other.id === d.id) return [];
    const decision = currentDecision(s, other.id);
    const fields = decision?.snapshot ?? requestDetails(s, other);
    return fields.provider === details.provider &&
      fields.external.trim() === reference
      ? [
          {
            label: other.id + " · " + (decision?.outcome ?? "Pending"),
            client: other.client,
            receipt: other.receiptId,
            amount: fields.amount,
            date: fields.date,
            provider: fields.provider,
          },
        ]
      : [];
  });
}

export function reviewPayment(d: Deposit, details: Details, session?: Session) {
  const matches = session ? matchingReferences(session, d, details) : [];
  const cents = Math.round(details.amount * 100) - Math.round(d.amount * 100);
  const difference = cents / 100;
  const amountWarning = cents
    ? money(Math.abs(difference)) +
      " USD " +
      (cents > 0 ? "above" : "below") +
      " receipt"
    : "";
  const providerChanged = details.provider !== d.provider;
  const dateChanged = details.date !== d.paymentDate;
  const payerMismatch = d.client !== d.referenceClient;
  const warnings: string[] = [];
  if (amountWarning)
    warnings.push(amountWarning + " (" + money(d.amount) + " USD).");
  if (payerMismatch)
    warnings.push(
      "Receipt payer " + d.referenceClient + " differs from " + d.client + ".",
    );
  if (providerChanged)
    warnings.push(
      "Provider changed from " + d.provider + " to " + details.provider + ".",
    );
  if (dateChanged)
    warnings.push(
      "Payment date changed from " +
        d.paymentDate +
        " to " +
        details.date +
        ".",
    );
  if (matches.length)
    warnings.push(
      "Same External ID at " +
        details.provider +
        " on " +
        matches.map((match) => match.label).join(", ") +
        ". Check for a duplicate payment.",
    );
  if (d.balanceFlag)
    warnings.push("The original balance check requires manual review.");
  return {
    difference,
    amountWarning,
    payerMismatch,
    matches,
    providerChanged,
    dateChanged,
    generalFlagged:
      payerMismatch || providerChanged || dateChanged || matches.length > 0,
    warnings,
    balanceFlagged: d.balanceFlag || cents !== 0,
  };
}

// Upload batches end with "Upload failed" if even one file was rejected.
// The journal survives a reload, a handoff and an undone approval.
export function needsUploadReview(s: Session, id: string) {
  for (let i = s.events.length - 1; i >= 0; i--) {
    const event = s.events[i];
    if (event.group !== "Documents" || event.id !== id) continue;
    if (event.title === "Upload failed") return true;
    if (event.title === "File uploaded") return false;
  }
  return false;
}

export function recordDecision(
  s: Session,
  deposit: Deposit,
  input: DecisionInput,
  now: number,
  documents?: DocumentSnapshot,
): Session {
  const { id } = deposit;
  if (s.pendingHandoff || s.queue[0] !== id) return s;
  if (input.outcome === "Approved" && !input.basis && needsUploadReview(s, id))
    return s;
  if (
    input.outcome === "Skipped" &&
    (!input.reason.trim() || !validDelay(input.minutes, now))
  )
    return s;
  const basis =
    input.outcome === "Approved"
      ? (input.basis ?? { kind: "original" as const })
      : undefined;
  if (
    basis?.kind === "attachment" &&
    (!basis.verified ||
      documents?.selected !== basis.id ||
      !documents.files.some((file) => file.id === basis.id))
  )
    return s;
  const record = {
    ...(basis ? { basis } : {}),
    id,
    at: new Date(now).toISOString(),
    operator: operatorName(s),
    snapshot: { ...requestDetails(s, deposit) },
    ...(documents ? { documents } : {}),
  };
  const warnings =
    input.outcome === "Approved"
      ? reviewPayment(deposit, record.snapshot, s).warnings
      : [];
  const decision: Decision =
    input.outcome === "Skipped"
      ? {
          ...record,
          ...input,
          returnAt: new Date(now + input.minutes * 60000).toISOString(),
        }
      : {
          ...record,
          ...input,
          ...(warnings.length ? { reviewWarnings: warnings } : {}),
        };
  return {
    ...s,
    queue: s.queue.slice(1),
    decisions: [...s.decisions, decision],
  };
}

export function validDelay(minutes: number, now: number) {
  return (
    Number.isInteger(minutes) &&
    minutes > 0 &&
    Number.isFinite(new Date(now + minutes * 60000).getTime())
  );
}

export function deferredRequests(s: Session) {
  return s.decisions
    .filter(
      (entry): entry is Deferral =>
        entry.outcome === "Skipped" && !entry.returnedAt,
    )
    .sort((a, b) => Date.parse(a.returnAt) - Date.parse(b.returnAt));
}

// Use the same transition for a timer, returning to a background tab and reopening the app.
export function returnRequests(
  s: Session,
  now: number,
  early?: Deferral,
  dueBy = now,
): Session {
  const due = deferredRequests(s).filter(
    (entry) => entry === early || Date.parse(entry.returnAt) <= dueBy,
  );
  if (!due.length) return s;
  const returnedAt = new Date(now).toISOString();
  return {
    ...s,
    queue: [...s.queue, ...due.map((entry) => entry.id)],
    decisions: s.decisions.map((entry) =>
      entry.outcome === "Skipped" && due.includes(entry)
        ? {
            ...entry,
            returnedAt,
            returnMode: entry === early ? "early" : "timer",
          }
        : entry,
    ),
  };
}

export function latestReturn(session: Session, id: string) {
  if (!session.queue.includes(id)) return;
  for (let i = session.decisions.length - 1; i >= 0; i--) {
    const entry = session.decisions[i];
    if (entry.id === id)
      return entry.outcome === "Skipped" && entry.returnedAt
        ? entry
        : undefined;
  }
}

export function shiftTotals(s: Session) {
  let approved = 0,
    declined = 0,
    cents = 0;
  for (const decision of s.decisions.slice(firstDecision(s))) {
    if (decision?.outcome === "Approved") {
      const d = catalog.find((item) => item.id === decision.id)!;
      approved++;
      cents += Math.round(
        (decision.snapshot ?? requestDetails(s, d)).amount * 100,
      );
    } else if (decision?.outcome === "Declined") declined++;
  }
  return { approved, declined, total: cents / 100 };
}

export function currentDecision(s: Session, id: string) {
  if (s.queue.includes(id)) return undefined;
  return s.decisions
    .slice()
    .reverse()
    .find((entry) => entry.id === id);
}

export function searchRequests(
  session: Session,
  query: string,
  pendingOnly = false,
) {
  const pending = session.queue.map(
    (id) => catalog.find((item) => item.id === id)!,
  );
  const items = pendingOnly
    ? pending
    : [
        ...pending,
        ...received(session).filter((item) => !session.queue.includes(item.id)),
      ];
  const term = query.trim().toLowerCase();
  const matches = (value: string) => value.toLowerCase().includes(term);
  return items.flatMap((item) => {
    const decision = currentDecision(session, item.id);
    const details = decision?.snapshot ?? requestDetails(session, item);
    const primary = [item.id, item.client, details.provider];
    const fields = [
      ["Payer", item.referenceClient],
      ["Client ID", item.customerId],
      ["Trading account", item.trading],
      ["Payment account", item.account],
      ["Description", item.reference],
      ["Reference", item.receiptId],
      ["Method", paymentMethod(details.provider)],
      ["Receipt provider", item.provider],
      ["External ID", details.external],
    ];
    const direct = primary.some(matches);
    const match = direct
      ? undefined
      : fields.find(([, value]) => matches(value));
    return direct || match ? [{ item, details, decision, match }] : [];
  });
}

export function undoDecision(s: Session, id: string): Session {
  if (
    s.pendingHandoff ||
    s.decisions.length <= firstDecision(s) ||
    s.decisions.at(-1)?.id !== id
  )
    return s;
  return {
    ...s,
    queue: [id, ...s.queue.filter((item) => item !== id)],
    decisions: s.decisions.slice(0, -1),
  };
}

export function fresh(now = Date.now(), operator = currentOperator): Session {
  return {
    arrivals: [],
    nextArrival: now + arrivalInterval,
    events: initialEvents(now, [], operator),
    startedAt: now,
    pausedMs: 0,
    activity: "Working on requests",
    activitySince: now,
    queue: deposits.map((d) => d.id),
    decisions: [],
    edits: {},
    paused: false,
    notes: {},
  };
}

// Keep the session clock and attachment namespace across work periods.
// Only an explicit start creates the first intake deadline.
export function unopened(): Session {
  return { ...fresh(0), access: "new", events: [], nextArrival: undefined };
}

export type Priority = (typeof paymentGroups)[number]["method"] | "Queue order";

export function queueMethod(s: Session, id: string) {
  const d = catalog.find((item) => item.id === id)!;
  return paymentMethod(requestDetails(s, d).provider);
}

export function beginWork(
  s: Session,
  operator: string,
  priority: Priority,
  automatic: boolean,
  now: number,
): Session {
  if (!shiftOperators.includes(operator) || s.access === "working") return s;
  if (s.access !== "new" && s.endedAt === undefined) {
    if (operatorName(s) !== operator && s.pendingHandoff?.to !== operator)
      return s;
    const saved = advanceQueue(s, now);
    const gap = Math.max(0, now - (s.pausedAt ?? now));
    return logEvent(
      {
        ...saved,
        access: "working",
        handoffViewer: s.pendingHandoff ? operator : undefined,
        paused: false,
        pausedAt: undefined,
        pausedMs: s.pausedMs + gap,
        activitySince: s.activitySince + gap,
      },
      { at: now, group: "Shift", title: "Signed in", actor: operator },
    );
  }
  const base =
    s.access === "new"
      ? {
          ...fresh(now, operator),
          dark: s.dark,
          confirmDecision: s.confirmDecision,
        }
      : logEvent(advanceQueue(s, now), {
          at: now,
          group: "Shift",
          title: "Shift started",
          actor: operator,
        });
  const rank = (id: string) => Number(queueMethod(base, id) !== priority);
  const queue =
    priority === "Queue order"
      ? base.queue
      : [...base.queue].sort((a, b) => rank(a) - rank(b));
  const started: Session = {
    ...base,
    queue,
    access: "working",
    endedAt: undefined,
    period: { operator, start: now, decisionCount: base.decisions.length },
    activity: "Working on requests",
    activitySince: now,
    paused: false,
    pausedAt: undefined,
    pausedMs: 0,
  };
  return setIntake(
    priority === "Queue order"
      ? started
      : logEvent(started, {
          at: now,
          group: "Queue",
          title: "Review order changed",
          actor: operator,
          detail: priority + " first",
        }),
    automatic,
    now,
  );
}

export type ExitAction = "End shift" | "Sign out";

export function leaveWork(
  s: Session,
  action: ExitAction,
  now: number,
): Session {
  if (s.access !== "working" || (s.pendingHandoff && action === "End shift"))
    return s;
  const end = action === "End shift";
  const pausedAt = s.pendingHandoff ? undefined : (s.pausedAt ?? now);
  return logEvent(
    {
      ...advanceQueue(s, now),
      access: "away",
      handoffViewer: undefined,
      paused: !s.pendingHandoff,
      pausedAt,
      endedAt: end ? now : undefined,
    },
    {
      at: now,
      group: "Shift",
      actor: s.handoffViewer ?? operatorName(s),
      title: end ? "Shift ended" : "Signed out",
    },
  );
}
const optionalText = (value: unknown) =>
  value === undefined || typeof value === "string";

function validDetails(fields: Details) {
  const c = fields?.correction;
  return (
    fields &&
    Number.isFinite(fields.amount) &&
    fields.amount > 0 &&
    (fields.requestedAmount === undefined ||
      (Number.isFinite(fields.requestedAmount) &&
        fields.requestedAmount > 0)) &&
    typeof fields.external === "string" &&
    typeof fields.date === "string" &&
    Number.isFinite(Date.parse(fields.date)) &&
    paymentGroups.some((group) =>
      group.providers.some((provider) => provider === fields.provider),
    ) &&
    (c === undefined ||
      (c &&
        [c.requested, c.previous, c.corrected].every(Number.isFinite) &&
        optionalText(c.reason) &&
        optionalText(c.comment)))
  );
}

function validTextNode(node: import("@tiptap/core").JSONContent) {
  if (node?.type !== "text" || typeof node.text !== "string") return false;
  if (node.marks === undefined) return true;
  return (
    Array.isArray(node.marks) &&
    node.marks.every(
      (mark) =>
        mark &&
        typeof mark.type === "string" &&
        (mark.attrs?.color == null || typeof mark.attrs.color === "string") &&
        optionalText(mark.attrs?.href),
    )
  );
}

function validNote(note: Note) {
  if (
    !note ||
    typeof note.author !== "string" ||
    typeof note.text !== "string" ||
    typeof note.at !== "string" ||
    !Number.isFinite(Date.parse(note.at)) ||
    typeof note.private !== "boolean" ||
    !optionalText(note.id)
  )
    return false;
  if (note.doc === undefined) return true;
  return (
    note.doc?.type === "doc" &&
    Array.isArray(note.doc.content) &&
    note.doc.content.every(
      (block) =>
        block?.type === "paragraph" &&
        (block.content === undefined ||
          (Array.isArray(block.content) && block.content.every(validTextNode))),
    )
  );
}

// Each received request is either active, awaiting return, or closed.
// A completed Skip is history and does not consume the request.
function validQueue(queue: string[], decisions: Decision[], ids: Set<string>) {
  if (!Array.isArray(queue) || !Array.isArray(decisions)) return false;
  const active = new Set(ids);
  for (const entry of decisions) {
    if (
      !entry ||
      !active.has(entry.id) ||
      typeof entry.at !== "string" ||
      !Number.isFinite(Date.parse(entry.at)) ||
      ![entry.operator, entry.reason, entry.comment].every(optionalText) ||
      (entry.snapshot !== undefined && !validDetails(entry.snapshot)) ||
      (entry.reviewWarnings !== undefined &&
        (!Array.isArray(entry.reviewWarnings) ||
          !entry.reviewWarnings.every((text) => typeof text === "string")))
    )
      return false;
    const docs = entry.documents;
    if (
      docs !== undefined &&
      (!docs ||
        typeof docs.selected !== "string" ||
        !Array.isArray(docs.files) ||
        !docs.files.every(
          (file) =>
            file &&
            typeof file.id === "string" &&
            typeof file.name === "string",
        ))
    )
      return false;
    if (
      entry.basis?.kind === "attachment" &&
      (typeof entry.basis.id !== "string" ||
        !entry.basis.verified ||
        docs?.selected !== entry.basis.id)
    )
      return false;
    if (entry.outcome === "Skipped") {
      if (
        typeof entry.reason !== "string" ||
        !Number.isInteger(entry.minutes) ||
        entry.minutes <= 0 ||
        typeof entry.returnAt !== "string" ||
        !Number.isFinite(Date.parse(entry.returnAt))
      )
        return false;
      if (entry.returnedAt !== undefined) {
        if (
          typeof entry.returnedAt !== "string" ||
          !Number.isFinite(Date.parse(entry.returnedAt))
        )
          return false;
        continue;
      }
    } else if (entry.outcome !== "Approved" && entry.outcome !== "Declined")
      return false;
    active.delete(entry.id);
  }
  return queue.length === active.size && queue.every((id) => active.delete(id));
}

function validStoredShift(saved: Session) {
  if (!saved || !Number.isFinite(saved.startedAt)) return false;
  const { arrivals, events, queue, decisions, edits, notes } = saved;
  if (
    saved.access !== undefined &&
    saved.access !== "working" &&
    saved.access !== "away"
  )
    return false;
  if (
    saved.handoffViewer !== undefined &&
    (!saved.pendingHandoff ||
      ![saved.pendingHandoff.from, saved.pendingHandoff.to].includes(
        saved.handoffViewer,
      ))
  )
    return false;
  if (
    saved.endedAt !== undefined &&
    (!Number.isFinite(saved.endedAt) ||
      saved.access !== "away" ||
      saved.pendingHandoff)
  )
    return false;
  const p = saved.period;
  if (
    p !== undefined &&
    (!p ||
      !shiftOperators.includes(p.operator) ||
      !Number.isFinite(p.start) ||
      !Number.isInteger(p.decisionCount) ||
      p.decisionCount < 0 ||
      p.decisionCount > decisions?.length)
  )
    return false;
  // Older shifts can predate the arrival schedule and the event log.
  if (
    arrivals !== undefined &&
    (!Array.isArray(arrivals) ||
      arrivals.length > incoming.length ||
      !arrivals.every(Number.isFinite))
  )
    return false;
  if (
    events !== undefined &&
    (!Array.isArray(events) ||
      !events.every(
        (e) =>
          e &&
          typeof e.title === "string" &&
          [
            "Queue",
            "Review",
            "Documents",
            "Comments",
            "Decisions",
            "Shift",
          ].includes(e.group),
      ))
  )
    return false;
  const ids = new Set(
    catalog
      .slice(0, deposits.length + (arrivals?.length ?? 0))
      .map((d) => d.id),
  );
  if (!validQueue(queue, decisions, ids)) return false;
  const validHandoff = (h: Handoff) =>
    h &&
    shiftOperators.includes(h.from) &&
    shiftOperators.includes(h.to) &&
    h.to !== h.from &&
    Number.isFinite(h.sentAt) &&
    Number.isFinite(h.workMs) &&
    Number.isInteger(h.decisionCount) &&
    h.decisionCount >= 0 &&
    h.decisionCount <= decisions.length &&
    typeof h.note === "string" &&
    h.totals &&
    Number.isFinite(h.totals.total) &&
    Number.isInteger(h.totals.approved) &&
    Number.isInteger(h.totals.declined) &&
    Array.isArray(h.items) &&
    h.items.length > 0 &&
    h.items.every(
      (row) =>
        row &&
        ids.has(row.id) &&
        Number.isFinite(row.amount) &&
        typeof row.provider === "string" &&
        (row.lastAction === undefined ||
          (row.lastAction &&
            typeof row.lastAction.title === "string" &&
            typeof row.lastAction.actor === "string" &&
            Number.isFinite(row.lastAction.at))) &&
        [row.nextStep, row.comment, row.reason].every(
          (value) => value === undefined || typeof value === "string",
        ) &&
        (row.returnAt === undefined ||
          Number.isFinite(Date.parse(row.returnAt))) &&
        Array.isArray(row.warnings) &&
        row.warnings.every((value) => typeof value === "string"),
    );
  return (
    (saved.handoffs === undefined ||
      (Array.isArray(saved.handoffs) &&
        saved.handoffs.every(
          (h) => validHandoff(h) && Number.isFinite(h.acceptedAt),
        ))) &&
    (saved.pendingHandoff === undefined ||
      validHandoff(saved.pendingHandoff)) &&
    edits &&
    typeof edits === "object" &&
    !Array.isArray(edits) &&
    Object.entries(edits).every(
      ([id, fields]) => ids.has(id) && validDetails(fields),
    ) &&
    notes &&
    typeof notes === "object" &&
    !Array.isArray(notes) &&
    Object.entries(notes).every(
      ([id, rows]) =>
        ids.has(id) && Array.isArray(rows) && rows.every(validNote),
    )
  );
}

// Only a missing key means a new shift. Never overwrite an unreadable shift.
export function readSession(writable = true): Session | undefined {
  try {
    const raw = localStorage.getItem(sessionKey);
    if (raw === null) return unopened();
    const saved = JSON.parse(raw);
    if (validStoredShift(saved)) {
      const session = { ...fresh(saved.startedAt), ...saved };
      if (!saved.events)
        session.events = initialEvents(
          session.startedAt,
          session.decisions,
          operatorName(session),
        );
      else
        session.events = session.events.map((event: DeskEvent) => {
          if (event.group !== "Decisions") return event;
          if (event.title === "Deferred") return { ...event, title: "Skipped" };
          if (
            event.title === "Decision undone" &&
            event.detail === "Deferred → Pending"
          )
            return { ...event, detail: "Skipped → Pending" };
          return event;
        });
      if (saved.arrivals && !saved.nextArrival) delete session.nextArrival;
      try {
        const prefs = JSON.parse(localStorage.getItem(preferencesKey) ?? "{}");
        session.dark = prefs.dark ?? saved.dark;
        session.confirmDecision =
          prefs.confirmDecision ?? saved.confirmDecision;
      } catch {
        // A broken preference must not reset the queue.
      }
      if (session.activity === "Meal / break") {
        session.activity = "Working on requests";
        session.paused = true;
        session.pausedAt ??= Date.now();
      }
      if (!writable) return session;
      return advanceQueue(session, Date.now());
    }
  } catch {
    // Includes storage access errors, malformed JSON and failed migrations.
  }
  return undefined;
}
export const money = (amount: number) =>
  amount.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

export const arrivalInterval = 90_000;
export const shiftEpoch = Date.parse("2025-08-23T13:53:00");

export function received(session: Session) {
  return catalog.slice(0, deposits.length + session.arrivals.length);
}

export function receivedAt(s: Session, d: Deposit) {
  return (
    s.arrivals[incoming.indexOf(d)] ??
    s.startedAt + Date.parse("2025-08-23T" + d.time) - shiftEpoch
  );
}

export function logEvent(s: Session, event: DeskEvent): Session {
  return { ...s, events: [...s.events, event] };
}

export function decisionEvent(decision: Decision): DeskEvent {
  const snapshot = decision.snapshot;
  return {
    id: decision.id,
    actor: decision.operator ?? currentOperator,
    at: Date.parse(decision.at),
    group: "Decisions",
    title: decision.outcome,
    detail: [
      snapshot && money(snapshot.amount) + " USD · " + snapshot.provider,
      decision.reason,
      decision.outcome === "Skipped" && decision.minutes + " min",
      decision.comment,
      ...(decision.reviewWarnings ?? []),
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

function initialEvents(
  startedAt: number,
  decisions: Decision[] = [],
  operator = currentOperator,
): DeskEvent[] {
  const events: DeskEvent[] = [
    {
      at: startedAt,
      group: "Shift",
      actor: operator,
      title: "Shift started",
    },
  ];
  for (const d of deposits) {
    events.push({
      id: d.id,
      at: startedAt + Date.parse("2025-08-23T" + d.time) - shiftEpoch,
      actor: "System",
      group: "Queue",
      title: "Request received",
      detail: d.provider + " · " + money(d.amount) + " USD",
    });
    for (const note of d.comments)
      events.push({
        id: d.id,
        at: startedAt + Date.parse(note.at) - shiftEpoch,
        actor: note.author,
        group: "Comments",
        title: note.private ? "Team comment added" : "Comment added",
        detail: note.text,
      });
  }
  for (const entry of decisions) {
    events.push(decisionEvent(entry));
    if (entry.outcome === "Skipped" && entry.returnedAt)
      events.push({
        id: entry.id,
        at: Date.parse(entry.returnedAt),
        actor: "System",
        group: "Queue",
        title: "Returned to queue",
      });
  }
  return events.sort((a, b) => a.at - b.at);
}

export function receiveNext(s: Session, now: number): Session {
  const d = incoming[s.arrivals.length];
  if (!d) return s;
  const arrivals = [...s.arrivals, now];
  // Seed the working amount only on arrival. Previously received tickets
  // keep their original values, including after a reload or an upgrade.
  const amount = d.requestedAmount ?? d.amount;
  const edits =
    d.requestedAmount === undefined
      ? s.edits
      : {
          ...s.edits,
          [d.id]: { ...requestDetails(s, d), amount, requestedAmount: amount },
        };
  return logEvent(
    {
      ...s,
      arrivals,
      edits,
      queue: [...s.queue, d.id],
      nextArrival:
        s.nextArrival && arrivals.length < incoming.length
          ? now + arrivalInterval
          : undefined,
    },
    {
      id: d.id,
      actor: "System",
      group: "Queue",
      at: now,
      title: "Request received",
      detail: d.provider + " · " + money(amount) + " USD",
    },
  );
}

export function setIntake(s: Session, enabled: boolean, now: number) {
  if (
    s.pendingHandoff ||
    s.arrivals.length === incoming.length ||
    enabled === !!s.nextArrival
  )
    return s;
  return logEvent(
    { ...s, nextArrival: enabled ? now + arrivalInterval : undefined },
    {
      actor: operatorName(s),
      group: "Shift",
      at: now,
      title: enabled
        ? "Automatic arrivals resumed"
        : "Automatic arrivals paused",
    },
  );
}

export function returnWithHistory(
  s: Session,
  now: number,
  early?: Deferral,
  dueBy = now,
) {
  const next = returnRequests(s, now, early, dueBy);
  if (next === s) return s;
  return next.queue.slice(s.queue.length).reduce(
    (state, id) =>
      logEvent(state, {
        id,
        group: "Queue",
        at: now,
        actor: id === early?.id ? operatorName(s) : "System",
        title: id === early?.id ? "Returned early" : "Returned to queue",
      }),
    next,
  );
}

// Replay both sources in deadline order when a suspended tab wakes up.
export function advanceQueue(s: Session, now: number) {
  let next = s;
  while (
    next.nextArrival &&
    next.nextArrival <= now &&
    next.arrivals.length < incoming.length
  ) {
    const due = next.nextArrival;
    // Queue position uses the deadline, but the actual return is on wake.
    next = receiveNext(returnWithHistory(next, now, undefined, due), due);
  }
  return returnWithHistory(next, now);
}

// Handoffs keep the original session clock and IndexedDB namespace. Only the
// operator's activity, work counter and decision boundary restart on acceptance.
export function handoffItems(s: Session): HandoffItem[] {
  const skipped = deferredRequests(s);
  const actions = new Map<string, DeskEvent>();
  for (const event of s.events) {
    if (
      !event.id ||
      event.group === "Shift" ||
      event.title === "Request opened"
    )
      continue;
    if ((actions.get(event.id)?.at ?? 0) <= event.at)
      actions.set(event.id, event);
  }
  return [...s.queue, ...skipped.map((item) => item.id)].map((id) => {
    const deposit = catalog.find((d) => d.id === id)!;
    const details = requestDetails(s, deposit);
    const waiting = skipped.find((item) => item.id === id);
    const lastSkip = waiting ?? latestReturn(s, id);
    const action = actions.get(id);
    const { warnings } = reviewPayment(deposit, details, s);
    if (needsUploadReview(s, id))
      warnings.push(
        "Upload failed. Retry or choose the document you verified.",
      );
    return {
      id,
      lastAction: action && {
        title: action.title,
        at: action.at,
        actor: action.actor,
      },
      provider: details.provider,
      amount: details.amount,
      returnAt: waiting?.returnAt,
      reason: lastSkip?.reason,
      comment: lastSkip?.comment,
      warnings,
    };
  });
}

function handoffEvents(
  s: Session,
  h: Handoff,
  actor: string,
  title: "Handoff sent" | "Handoff accepted" | "Handoff recalled",
  at: number,
) {
  const direction = h.from + " → " + h.to;
  const action = {
    "Handoff sent": "Request handed over",
    "Handoff accepted": "Request taken over",
    "Handoff recalled": "Request reclaimed",
  }[title];
  const events: DeskEvent[] = [
    ...h.items.map(
      ({ id, nextStep }): DeskEvent => ({
        group: "Shift",
        actor,
        title: action,
        at,
        id,
        detail:
          nextStep && title === "Handoff sent"
            ? direction + " · " + nextStep
            : direction,
      }),
    ),
    {
      group: "Shift",
      actor,
      title,
      at,
      detail:
        direction +
        " · " +
        h.items.length +
        (h.items.length === 1 ? " request" : " requests"),
    },
  ];
  return { ...s, events: [...s.events, ...events] };
}

export const handoffNoteLimit = 500;
export const nextStepLimit = 250;

export function sendHandoff(
  s: Session,
  to: string,
  note: string,
  steps: Record<string, string>,
  now: number,
): Session {
  const from = operatorName(s);
  if (
    s.paused ||
    s.pendingHandoff ||
    !shiftOperators.includes(to) ||
    to === from ||
    note.length > handoffNoteLimit
  )
    return s;
  const current = advanceQueue(s, now);
  const items = handoffItems(current).map((item) => ({
    ...item,
    nextStep: steps[item.id]?.trim() || undefined,
  }));
  if (
    !items.length ||
    items.some((item) => (steps[item.id]?.length ?? 0) > nextStepLimit)
  )
    return s;
  const pendingHandoff: Handoff = {
    from,
    to,
    items,
    note: note.trim(),
    sentAt: now,
    decisionCount: current.decisions.length,
    workMs: Math.max(0, now - shiftStartedAt(current) - current.pausedMs),
    totals: shiftTotals(current),
  };
  return handoffEvents(
    { ...current, pendingHandoff },
    pendingHandoff,
    from,
    "Handoff sent",
    now,
  );
}

export function acceptHandoff(s: Session, now: number): Session {
  const h = s.pendingHandoff;
  if (!h || s.handoffViewer === h.from) return s;
  const current = advanceQueue(s, now);
  const next = handoffEvents(
    {
      ...current,
      pendingHandoff: undefined,
      handoffViewer: undefined,
      handoffs: [...(s.handoffs ?? []), { ...h, acceptedAt: now }],
      period: undefined,
      activity: "Working on requests",
      activitySince: now,
      paused: false,
      pausedMs: 0,
      pausedAt: undefined,
    },
    h,
    h.to,
    "Handoff accepted",
    now,
  );
  return logEvent(next, {
    at: now,
    actor: h.to,
    group: "Shift",
    title: "Shift started",
  });
}

export function recallHandoff(s: Session, now: number): Session {
  const h = s.pendingHandoff;
  if (!h || s.handoffViewer === h.to) return s;
  const gap = Math.max(0, now - h.sentAt);
  return handoffEvents(
    {
      ...advanceQueue(s, now),
      pendingHandoff: undefined,
      handoffViewer: undefined,
      pausedMs: s.pausedMs + gap,
      activitySince: s.activitySince + gap,
    },
    h,
    h.from,
    "Handoff recalled",
    now,
  );
}
